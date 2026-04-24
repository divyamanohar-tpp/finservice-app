import { Router } from "express";
import { z } from "zod";
import { InvoiceStatus } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { writeAudit } from "../lib/audit.js";
import { computeAgingBuckets, scoreInvoiceRisk } from "../services/ar.service.js";
import { enqueueReminder } from "../lib/jobs.js";

export const arRouter = Router();
arRouter.use(requireAuth);

arRouter.get("/invoices", async (req, res) => {
  const tenantId = req.auth!.tenantId;
  const items = await prisma.invoice.findMany({
    where: { tenantId },
    orderBy: { dueDate: "asc" },
    include: { payments: true },
  });
  res.json(items);
});

arRouter.get("/aging", async (req, res) => {
  const tenantId = req.auth!.tenantId;
  const invoices = await prisma.invoice.findMany({ where: { tenantId } });
  const buckets = computeAgingBuckets(invoices);
  const dso =
    invoices.length > 0
      ? invoices.reduce((s, i) => {
          const days = Math.max(
            0,
            Math.floor((Date.now() - i.issueDate.getTime()) / (1000 * 60 * 60 * 24))
          );
          return s + days;
        }, 0) / invoices.length
      : 0;
  res.json({ buckets, dso: Math.round(dso) });
});

arRouter.post("/invoices/:id/remind", requireRole("ADMIN", "ANALYST"), async (req, res) => {
  const tenantId = req.auth!.tenantId;
  const id = String(req.params.id);
  const queued = await enqueueReminder(tenantId, id);
  let body: { channel: string; body: string } | null = null;
  if (!queued.queued) {
    const svc = await import("../services/ar.service.js");
    const r = await svc.simulateReminder(tenantId, id);
    if (r) body = r;
  }
  await writeAudit({
    tenantId,
    userId: req.auth!.sub,
    action: "AR_REMINDER",
    resourceType: "Invoice",
    resourceId: id,
    metadata: { queued: queued.queued },
  });
  res.json({ ok: true, queued: queued.queued, simulated: body });
});

arRouter.post("/invoices/:id/risk", requireRole("ADMIN", "ANALYST"), async (req, res) => {
  const tenantId = req.auth!.tenantId;
  const id = String(req.params.id);
  const inv = await prisma.invoice.findFirst({ where: { id, tenantId } });
  if (!inv) return res.status(404).json({ error: "Not found" });
  const risk = await scoreInvoiceRisk(id);
  await writeAudit({
    tenantId,
    userId: req.auth!.sub,
    action: "AR_RISK_SCORE",
    resourceType: "Invoice",
    resourceId: id,
    metadata: { risk },
  });
  res.json({ risk });
});

arRouter.post("/payments", requireRole("ADMIN", "ANALYST"), async (req, res) => {
  const tenantId = req.auth!.tenantId;
  const body = z
    .object({
      invoiceId: z.string().uuid().optional(),
      payerRef: z.string(),
      amount: z.number(),
      paidAt: z.string().datetime(),
      method: z.string(),
      reference: z.string().optional(),
    })
    .parse(req.body);

  const payment = await prisma.payment.create({
    data: {
      tenantId,
      invoiceId: body.invoiceId,
      payerRef: body.payerRef,
      amount: body.amount,
      paidAt: new Date(body.paidAt),
      method: body.method,
      reference: body.reference,
    },
  });

  if (body.invoiceId) {
    const inv = await prisma.invoice.findFirst({ where: { id: body.invoiceId, tenantId } });
    if (inv) {
      const newPaid = Number(inv.paidAmount) + body.amount;
      let nextStatus: InvoiceStatus = inv.status;
      if (newPaid >= Number(inv.amount)) nextStatus = InvoiceStatus.PAID;
      else if (newPaid > 0) nextStatus = InvoiceStatus.PARTIAL;
      await prisma.invoice.update({
        where: { id: inv.id },
        data: { paidAmount: newPaid, status: nextStatus },
      });
    }
  }

  await writeAudit({
    tenantId,
    userId: req.auth!.sub,
    action: "PAYMENT_RECORDED",
    resourceType: "Payment",
    resourceId: payment.id,
  });
  res.json(payment);
});
