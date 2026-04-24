import { ReportType, Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma.js";

export async function buildFinancialStatements(params: {
  tenantId: string;
  entityName?: string;
  periodStart: Date;
  periodEnd: Date;
  createdById?: string | null;
}) {
  const { tenantId, periodStart, periodEnd, entityName = "Consolidated", createdById } = params;

  const txs = await prisma.transaction.findMany({
    where: { tenantId, postedAt: { gte: periodStart, lte: periodEnd } },
  });

  const revenue = txs
    .filter((t) => (t.category ?? "").toLowerCase().includes("revenue"))
    .reduce((s, t) => s + Number(t.amount), 0);
  const cogs = txs
    .filter((t) => (t.category ?? "").toLowerCase().includes("cogs"))
    .reduce((s, t) => s + Math.abs(Number(t.amount)), 0);
  const opex = txs
    .filter((t) => (t.category ?? "").toLowerCase().includes("opex"))
    .reduce((s, t) => s + Math.abs(Number(t.amount)), 0);

  const pl = {
    revenue,
    cogs,
    grossProfit: revenue - cogs,
    opex,
    operatingIncome: revenue - cogs - opex,
    period: { start: periodStart, end: periodEnd },
  };

  const invoices = await prisma.invoice.findMany({ where: { tenantId } });
  const ar = invoices
    .filter((i) => i.status !== "PAID" && i.status !== "VOID")
    .reduce((s, i) => s + (Number(i.amount) - Number(i.paidAmount)), 0);
  const cashLike = txs
    .filter((t) => (t.category ?? "").toLowerCase().includes("cash"))
    .reduce((s, t) => s + Number(t.amount), 0);

  const bs = {
    assets: { cashAndEquiv: cashLike, accountsReceivable: ar, total: cashLike + ar },
    liabilities: { accountsPayable: Math.max(0, opex * 0.3), total: Math.max(0, opex * 0.3) },
    equity: { retainedEarnings: pl.operatingIncome, total: pl.operatingIncome },
    periodEnd,
  };

  const operatingCf = pl.operatingIncome * 0.85;
  const investingCf = -Math.abs(cogs) * 0.1;
  const financingCf = Math.max(0, revenue * 0.05);
  const cf = {
    operating: operatingCf,
    investing: investingCf,
    financing: financingCf,
    netChange: operatingCf + investingCf + financingCf,
    period: { start: periodStart, end: periodEnd },
  };

  const snapshots = await prisma.$transaction([
    prisma.reportSnapshot.create({
      data: {
        tenantId,
        type: ReportType.PROFIT_LOSS,
        entityName,
        periodStart,
        periodEnd,
        data: pl as unknown as Prisma.InputJsonValue,
        createdById: createdById ?? undefined,
      },
    }),
    prisma.reportSnapshot.create({
      data: {
        tenantId,
        type: ReportType.BALANCE_SHEET,
        entityName,
        periodStart,
        periodEnd,
        data: bs as unknown as Prisma.InputJsonValue,
        createdById: createdById ?? undefined,
      },
    }),
    prisma.reportSnapshot.create({
      data: {
        tenantId,
        type: ReportType.CASH_FLOW,
        entityName,
        periodStart,
        periodEnd,
        data: cf as unknown as Prisma.InputJsonValue,
        createdById: createdById ?? undefined,
      },
    }),
  ]);

  return { pl: snapshots[0], balanceSheet: snapshots[1], cashFlow: snapshots[2] };
}
