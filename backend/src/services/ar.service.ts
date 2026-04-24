import { InvoiceStatus } from "@prisma/client";
import { prisma } from "../lib/prisma.js";

export function computeAgingBuckets(invoices: { dueDate: Date; amount: unknown; paidAmount: unknown }[]) {
  const now = Date.now();
  const buckets = { current: 0, d30: 0, d60: 0, d90: 0, d90p: 0 };
  for (const inv of invoices) {
    const open = Number(inv.amount) - Number(inv.paidAmount);
    if (open <= 0) continue;
    const daysPast = Math.floor((now - inv.dueDate.getTime()) / (1000 * 60 * 60 * 24));
    if (daysPast <= 0) buckets.current += open;
    else if (daysPast <= 30) buckets.d30 += open;
    else if (daysPast <= 60) buckets.d60 += open;
    else if (daysPast <= 90) buckets.d90 += open;
    else buckets.d90p += open;
  }
  return buckets;
}

export async function scoreInvoiceRisk(invoiceId: string) {
  const inv = await prisma.invoice.findUnique({ where: { id: invoiceId } });
  if (!inv) return null;
  const daysPast = Math.floor((Date.now() - inv.dueDate.getTime()) / (1000 * 60 * 60 * 24));
  const open = Number(inv.amount) - Number(inv.paidAmount);
  let risk = 0.1;
  if (daysPast > 0) risk += Math.min(0.5, daysPast / 120);
  if (open > 100_000) risk += 0.15;
  risk = Math.min(0.99, risk);
  await prisma.invoice.update({
    where: { id: invoiceId },
    data: { riskScore: risk, status: daysPast > 0 && inv.status === InvoiceStatus.OPEN ? InvoiceStatus.OVERDUE : inv.status },
  });
  return risk;
}

export async function simulateReminder(tenantId: string, invoiceId: string) {
  const inv = await prisma.invoice.findFirst({ where: { id: invoiceId, tenantId } });
  if (!inv) return null;
  const body = `Reminder: Invoice ${inv.number} for ${inv.customerName} — balance ${(
    Number(inv.amount) - Number(inv.paidAmount)
  ).toFixed(2)} ${inv.currency} due ${inv.dueDate.toISOString().slice(0, 10)}.`;
  await prisma.reminderLog.create({
    data: { tenantId, invoiceId, channel: "EMAIL_SIMULATED", body },
  });
  return { channel: "EMAIL_SIMULATED", body };
}
