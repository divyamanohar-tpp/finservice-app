import { Router } from "express";
import { z } from "zod";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { copilotChat } from "../services/ai.service.js";
import { writeAudit } from "../lib/audit.js";
import { prisma } from "../lib/prisma.js";
import { buildFinancialStatements } from "../services/reporting.service.js";

export const copilotRouter = Router();
copilotRouter.use(requireAuth);

copilotRouter.post("/chat", requireRole("ADMIN", "ANALYST", "VIEWER"), async (req, res) => {
  const tenantId = req.auth!.tenantId;
  const body = z
    .object({
      messages: z.array(
        z.object({
          role: z.enum(["user", "assistant", "system"]),
          content: z.string(),
        })
      ),
    })
    .parse(req.body);

  const result = await copilotChat(body.messages);
  await writeAudit({
    tenantId,
    userId: req.auth!.sub,
    action: "COPILOT_CHAT",
    resourceType: "Copilot",
    metadata: { provider: result.provider },
  });
  res.json(result);
});

copilotRouter.post("/generate-rule", requireRole("ADMIN", "ANALYST"), async (req, res) => {
  const tenantId = req.auth!.tenantId;
  const { intent } = z.object({ intent: z.string() }).parse(req.body);
  const rule = {
    name: `AI draft: ${intent.slice(0, 48)}`,
    triggerEvent: "UNMATCHED_LARGE",
    conditions: { minAmount: 10_000 },
    actions: { notifyRoles: ["ANALYST"], createTask: true },
    description: "Generated from natural language intent — review before enabling.",
  };
  const created = await prisma.workflowRule.create({
    data: {
      tenantId,
      name: rule.name,
      description: rule.description,
      triggerEvent: rule.triggerEvent,
      conditions: rule.conditions,
      actions: rule.actions,
      enabled: false,
    },
  });
  await writeAudit({
    tenantId,
    userId: req.auth!.sub,
    action: "COPILOT_RULE_DRAFT",
    resourceType: "WorkflowRule",
    resourceId: created.id,
    metadata: { intent },
  });
  res.json(created);
});

copilotRouter.post("/generate-report", requireRole("ADMIN", "ANALYST"), async (req, res) => {
  const tenantId = req.auth!.tenantId;
  const { period } = z.object({ period: z.enum(["month", "quarter"]) }).parse(req.body);
  const end = new Date();
  const start = new Date(end);
  if (period === "month") start.setMonth(start.getMonth() - 1);
  else start.setMonth(start.getMonth() - 3);
  const snapshots = await buildFinancialStatements({
    tenantId,
    periodStart: start,
    periodEnd: end,
    createdById: req.auth!.sub,
  });
  await writeAudit({
    tenantId,
    userId: req.auth!.sub,
    action: "COPILOT_REPORT",
    resourceType: "ReportSnapshot",
    metadata: { period },
  });
  res.json(snapshots);
});
