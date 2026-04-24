import { Router } from "express";
import { z } from "zod";
import { WorkflowTaskStatus, Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { writeAudit } from "../lib/audit.js";
import { transactionMatchesVisualPredicates } from "../services/visualRuleEval.js";

export const workflowsRouter = Router();
workflowsRouter.use(requireAuth);

workflowsRouter.get("/rules", async (_req, res) => {
  const tenantId = _req.auth!.tenantId;
  const rules = await prisma.workflowRule.findMany({ where: { tenantId }, orderBy: { createdAt: "desc" } });
  res.json(rules);
});

workflowsRouter.post("/rules", requireRole("ADMIN", "ANALYST"), async (req, res) => {
  const tenantId = req.auth!.tenantId;
  const body = z
    .object({
      name: z.string(),
      description: z.string().optional(),
      triggerEvent: z.string(),
      conditions: z.record(z.string(), z.any()),
      actions: z.record(z.string(), z.any()),
      enabled: z.boolean().optional(),
    })
    .parse(req.body);

  const rule = await prisma.workflowRule.create({
    data: {
      tenantId,
      name: body.name,
      description: body.description,
      triggerEvent: body.triggerEvent,
      conditions: body.conditions,
      actions: body.actions,
      enabled: body.enabled ?? true,
    },
  });

  await writeAudit({
    tenantId,
    userId: req.auth!.sub,
    action: "WORKFLOW_RULE_CREATE",
    resourceType: "WorkflowRule",
    resourceId: rule.id,
  });
  res.json(rule);
});

workflowsRouter.patch("/rules/:id", requireRole("ADMIN", "ANALYST"), async (req, res) => {
  const tenantId = req.auth!.tenantId;
  const id = String(req.params.id);
  const body = z
    .object({
      name: z.string().optional(),
      description: z.string().optional(),
      conditions: z.record(z.string(), z.any()).optional(),
      actions: z.record(z.string(), z.any()).optional(),
      enabled: z.boolean().optional(),
    })
    .parse(req.body);

  const data: Prisma.WorkflowRuleUpdateManyMutationInput = {};
  if (body.name !== undefined) data.name = body.name;
  if (body.description !== undefined) data.description = body.description;
  if (body.conditions !== undefined) data.conditions = body.conditions;
  if (body.actions !== undefined) data.actions = body.actions;
  if (body.enabled !== undefined) data.enabled = body.enabled;

  const rule = await prisma.workflowRule.updateMany({
    where: { id, tenantId },
    data,
  });
  if (rule.count === 0) return res.status(404).json({ error: "Not found" });
  const updated = await prisma.workflowRule.findFirst({ where: { id, tenantId } });
  await writeAudit({
    tenantId,
    userId: req.auth!.sub,
    action: "WORKFLOW_RULE_UPDATE",
    resourceType: "WorkflowRule",
    resourceId: id,
  });
  res.json(updated);
});

workflowsRouter.get("/tasks", async (_req, res) => {
  const tenantId = _req.auth!.tenantId;
  const tasks = await prisma.workflowTask.findMany({
    where: { tenantId },
    orderBy: { createdAt: "desc" },
    include: { assignee: { select: { id: true, name: true, email: true } } },
  });
  res.json(tasks);
});

workflowsRouter.post("/tasks", requireRole("ADMIN", "ANALYST"), async (req, res) => {
  const tenantId = req.auth!.tenantId;
  const body = z
    .object({
      title: z.string(),
      description: z.string().optional(),
      assigneeId: z.string().uuid().optional(),
      payload: z.record(z.string(), z.any()).optional(),
    })
    .parse(req.body);

  const task = await prisma.workflowTask.create({
    data: {
      tenantId,
      title: body.title,
      description: body.description,
      assigneeId: body.assigneeId,
      payload: body.payload,
    },
  });
  await writeAudit({
    tenantId,
    userId: req.auth!.sub,
    action: "WORKFLOW_TASK_CREATE",
    resourceType: "WorkflowTask",
    resourceId: task.id,
  });
  res.json(task);
});

workflowsRouter.post("/tasks/:id/transition", requireRole("ADMIN", "ANALYST"), async (req, res) => {
  const tenantId = req.auth!.tenantId;
  const id = String(req.params.id);
  const { status } = z.object({ status: z.nativeEnum(WorkflowTaskStatus) }).parse(req.body);
  const updated = await prisma.workflowTask.updateMany({
    where: { id, tenantId },
    data: { status },
  });
  if (updated.count === 0) return res.status(404).json({ error: "Not found" });
  const task = await prisma.workflowTask.findFirst({ where: { id, tenantId } });
  await writeAudit({
    tenantId,
    userId: req.auth!.sub,
    action: "WORKFLOW_TASK_TRANSITION",
    resourceType: "WorkflowTask",
    resourceId: id,
    metadata: { status },
  });
  res.json(task);
});

/** Evaluate seeded-style rules: e.g. unmatched txn -> create task */
workflowsRouter.post("/evaluate", requireRole("ADMIN", "ANALYST"), async (req, res) => {
  const tenantId = req.auth!.tenantId;
  const rules = await prisma.workflowRule.findMany({ where: { tenantId, enabled: true } });
  let created = 0;
  for (const rule of rules) {
    if (rule.triggerEvent === "UNMATCHED_LARGE") {
      const min = Number((rule.conditions as { minAmount?: number }).minAmount ?? 10_000);
      const txs = await prisma.transaction.findMany({
        where: { tenantId, status: "OPEN", amount: { gte: min } },
        take: 20,
      });
      for (const t of txs) {
        await prisma.workflowTask.create({
          data: {
            tenantId,
            title: `Review unmatched txn ${t.externalRef ?? t.id.slice(0, 8)}`,
            description: rule.name,
            payload: { transactionId: t.id, ruleId: rule.id },
          },
        });
        created++;
      }
    } else if (rule.triggerEvent === "VISUAL_RULE") {
      const cond = rule.conditions as {
        combinator?: string;
        predicates?: { field: string; op: string; value: string | number }[];
      };
      const preds = cond.predicates ?? [];
      const comb = cond.combinator === "OR" ? "OR" : "AND";
      const actions = rule.actions as { createTask?: boolean; assignToName?: string };
      if (!preds.length || !actions?.createTask) continue;

      const txs = await prisma.transaction.findMany({ where: { tenantId }, take: 300 });
      for (const t of txs) {
        if (!transactionMatchesVisualPredicates(t, preds, comb)) continue;
        await prisma.workflowTask.create({
          data: {
            tenantId,
            title: `${rule.name}: ${t.externalRef ?? t.id.slice(0, 8)}`,
            description: `Assign to ${actions.assignToName ?? "queue"}`,
            payload: { transactionId: t.id, ruleId: rule.id, visualRule: true },
          },
        });
        created++;
      }
    }
  }
  await writeAudit({
    tenantId,
    userId: req.auth!.sub,
    action: "WORKFLOW_EVALUATE",
    resourceType: "WorkflowRule",
    metadata: { created },
  });
  res.json({ created });
});
