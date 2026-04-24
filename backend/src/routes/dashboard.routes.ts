import { Router } from "express";
import { TransactionStatus, MatchStatus, InvoiceStatus } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import { requireAuth } from "../middleware/auth.js";

export const dashboardRouter = Router();
dashboardRouter.use(requireAuth);

dashboardRouter.get("/kpis", async (req, res) => {
  const tenantId = req.auth!.tenantId;

  const [invoices, txs, matches, tasks] = await Promise.all([
    prisma.invoice.findMany({ where: { tenantId } }),
    prisma.transaction.findMany({ where: { tenantId } }),
    prisma.matchGroup.findMany({ where: { tenantId, status: MatchStatus.CONFIRMED } }),
    prisma.workflowTask.findMany({ where: { tenantId, status: { not: "DONE" } } }),
  ]);

  const totalInvoices = invoices.length;
  const overdue = invoices.filter((i) => i.status === InvoiceStatus.OVERDUE).length;
  const openAr = invoices.reduce((s, i) => s + (Number(i.amount) - Number(i.paidAmount)), 0);

  const matched = txs.filter((t) => t.status === TransactionStatus.MATCHED).length;
  const matchRate = txs.length ? matched / txs.length : 0;

  const now = Date.now();
  const dso =
    invoices.length > 0
      ? Math.round(
          invoices.reduce((s, i) => {
            const days = Math.max(
              0,
              Math.floor((now - i.issueDate.getTime()) / (1000 * 60 * 60 * 24))
            );
            return s + days;
          }, 0) / invoices.length
        )
      : 0;

  // Close cycle proxy: open tasks + unmatched
  const unmatched = txs.filter((t) => t.status !== TransactionStatus.MATCHED).length;
  const closeCycleHours = Math.min(240, tasks.length * 4 + unmatched * 0.5);

  res.json({
    dso,
    matchRate: Math.round(matchRate * 1000) / 1000,
    openAr,
    overdueInvoices: overdue,
    totalInvoices,
    confirmedMatches: matches.length,
    openExceptions: txs.filter((t) => t.status === TransactionStatus.EXCEPTION).length,
    closeCycleHours: Math.round(closeCycleHours * 10) / 10,
    pendingTasks: tasks.length,
  });
});

dashboardRouter.get("/series", async (req, res) => {
  const tenantId = req.auth!.tenantId;
  const txs = await prisma.transaction.findMany({
    where: { tenantId },
    orderBy: { postedAt: "asc" },
    take: 500,
  });
  const byMonth = new Map<string, { revenue: number; expenses: number }>();
  for (const t of txs) {
    const key = t.postedAt.toISOString().slice(0, 7);
    const cur = byMonth.get(key) ?? { revenue: 0, expenses: 0 };
    const amt = Number(t.amount);
    const cat = (t.category ?? "").toLowerCase();
    if (cat.includes("revenue")) cur.revenue += amt;
    else if (cat.includes("opex") || cat.includes("cogs")) cur.expenses += Math.abs(amt);
    byMonth.set(key, cur);
  }
  const points = [...byMonth.entries()].map(([month, v]) => ({ month, ...v }));
  res.json(points);
});
