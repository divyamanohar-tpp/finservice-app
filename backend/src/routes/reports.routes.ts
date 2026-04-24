import { Router } from "express";
import { z } from "zod";
import { ReportType } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { writeAudit } from "../lib/audit.js";
import { buildFinancialStatements } from "../services/reporting.service.js";

export const reportsRouter = Router();
reportsRouter.use(requireAuth);

reportsRouter.get("/", async (req, res) => {
  const tenantId = req.auth!.tenantId;
  const type = req.query.type as ReportType | undefined;
  const items = await prisma.reportSnapshot.findMany({
    where: { tenantId, ...(type ? { type } : {}) },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  res.json(items);
});

reportsRouter.post("/generate", requireRole("ADMIN", "ANALYST"), async (req, res) => {
  const tenantId = req.auth!.tenantId;
  const body = z
    .object({
      entityName: z.string().optional(),
      periodStart: z.string().datetime(),
      periodEnd: z.string().datetime(),
    })
    .parse(req.body);

  const snapshots = await buildFinancialStatements({
    tenantId,
    entityName: body.entityName,
    periodStart: new Date(body.periodStart),
    periodEnd: new Date(body.periodEnd),
    createdById: req.auth!.sub,
  });

  await writeAudit({
    tenantId,
    userId: req.auth!.sub,
    action: "REPORT_GENERATE",
    resourceType: "ReportSnapshot",
    metadata: { ids: [snapshots.pl.id, snapshots.balanceSheet.id, snapshots.cashFlow.id] },
  });

  res.json(snapshots);
});

reportsRouter.get("/:id", async (req, res) => {
  const tenantId = req.auth!.tenantId;
  const id = String(req.params.id);
  const snap = await prisma.reportSnapshot.findFirst({
    where: { id, tenantId },
  });
  if (!snap) return res.status(404).json({ error: "Not found" });
  res.json(snap);
});
