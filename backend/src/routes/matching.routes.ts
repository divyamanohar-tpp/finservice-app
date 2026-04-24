import { Router } from "express";
import { z } from "zod";
import { MatchStatus, TransactionStatus } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { writeAudit } from "../lib/audit.js";
import {
  runRuleSuggestions,
  persistMatchGroup,
  aiBoostConfidence,
  flagAnomalies,
} from "../services/matching.service.js";
import { enqueueReconciliationScan } from "../lib/jobs.js";

export const matchingRouter = Router();
matchingRouter.use(requireAuth);

matchingRouter.get("/suggestions", requireRole("ADMIN", "ANALYST", "VIEWER"), async (req, res) => {
  const tenantId = req.auth!.tenantId;
  const groups = await prisma.matchGroup.findMany({
    where: { tenantId, status: { in: [MatchStatus.SUGGESTED, MatchStatus.CONFIRMED] } },
    include: { lines: { include: { transaction: true } } },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  res.json(groups);
});

matchingRouter.post("/scan", requireRole("ADMIN", "ANALYST"), async (req, res) => {
  const tenantId = req.auth!.tenantId;
  const queued = await enqueueReconciliationScan(tenantId);
  if (!queued.queued) {
    await flagAnomalies(tenantId);
    const suggestions = await runRuleSuggestions(tenantId);
    for (const s of suggestions) {
      const txs = await prisma.transaction.findMany({ where: { id: { in: s.transactionIds } } });
      const conf = aiBoostConfidence(
        txs.map((t) => ({ id: t.id, description: t.description })),
        s.confidence
      );
      await persistMatchGroup(tenantId, { ...s, confidence: conf }, MatchStatus.SUGGESTED);
    }
  }
  await writeAudit({ tenantId, userId: req.auth!.sub, action: "MATCH_SCAN", resourceType: "MatchGroup" });
  res.json({ ok: true, async: queued.queued });
});

matchingRouter.post("/suggestions", requireRole("ADMIN", "ANALYST"), async (req, res) => {
  const tenantId = req.auth!.tenantId;
  const body = z
    .object({
      transactionIds: z.array(z.string().uuid()).min(2),
      method: z.enum(["RULE_BASED", "AI_SUGGESTED", "MANUAL"]).default("MANUAL"),
    })
    .parse(req.body);

  const txs = await prisma.transaction.findMany({
    where: { id: { in: body.transactionIds }, tenantId },
  });
  if (txs.length !== body.transactionIds.length) {
    return res.status(400).json({ error: "Invalid transaction selection" });
  }
  const conf = aiBoostConfidence(
    txs.map((t) => ({ id: t.id, description: t.description })),
    body.method === "MANUAL" ? 1 : 0.85
  );
  const group = await persistMatchGroup(
    tenantId,
    {
      transactionIds: body.transactionIds,
      confidence: conf,
      method: body.method,
      rationale: "Manual group",
    },
    MatchStatus.SUGGESTED
  );
  await writeAudit({
    tenantId,
    userId: req.auth!.sub,
    action: "MATCH_SUGGEST_CREATE",
    resourceType: "MatchGroup",
    resourceId: group.id,
  });
  res.json(group);
});

matchingRouter.post("/:id/confirm", requireRole("ADMIN", "ANALYST"), async (req, res) => {
  const tenantId = req.auth!.tenantId;
  const id = String(req.params.id);
  const group = await prisma.matchGroup.findFirst({
    where: { id, tenantId },
    include: { lines: true },
  });
  if (!group) return res.status(404).json({ error: "Not found" });

  await prisma.$transaction(async (tx) => {
    await tx.matchGroup.update({ where: { id }, data: { status: MatchStatus.CONFIRMED } });
    await tx.transaction.updateMany({
      where: { id: { in: group.lines.map((l) => l.transactionId) }, tenantId },
      data: { status: TransactionStatus.MATCHED },
    });
  });

  await writeAudit({
    tenantId,
    userId: req.auth!.sub,
    action: "MATCH_CONFIRM",
    resourceType: "MatchGroup",
    resourceId: id,
  });
  res.json({ ok: true });
});

matchingRouter.post("/:id/reject", requireRole("ADMIN", "ANALYST"), async (req, res) => {
  const tenantId = req.auth!.tenantId;
  const id = String(req.params.id);
  const group = await prisma.matchGroup.findFirst({
    where: { id, tenantId },
    include: { lines: true },
  });
  if (!group) return res.status(404).json({ error: "Not found" });

  await prisma.$transaction(async (tx) => {
    await tx.matchGroup.update({ where: { id }, data: { status: MatchStatus.REJECTED } });
    await tx.transaction.updateMany({
      where: { id: { in: group.lines.map((l) => l.transactionId) }, tenantId },
      data: { status: TransactionStatus.OPEN },
    });
  });

  await writeAudit({
    tenantId,
    userId: req.auth!.sub,
    action: "MATCH_REJECT",
    resourceType: "MatchGroup",
    resourceId: id,
  });
  res.json({ ok: true });
});

matchingRouter.get("/exceptions", requireRole("ADMIN", "ANALYST", "VIEWER"), async (_req, res) => {
  const tenantId = _req.auth!.tenantId;
  const items = await prisma.transaction.findMany({
    where: { tenantId, status: { in: [TransactionStatus.EXCEPTION, TransactionStatus.OPEN] } },
    orderBy: { postedAt: "desc" },
    take: 200,
  });
  res.json(items);
});
