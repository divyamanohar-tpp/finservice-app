import { Router } from "express";
import { TransactionSource, TransactionStatus, Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { writeAudit } from "../lib/audit.js";

export const erpRouter = Router();
erpRouter.use(requireAuth);

/** Mock ERP connector — returns deterministic sample payloads */
erpRouter.get("/mock/ledger", requireRole("ADMIN", "ANALYST", "VIEWER"), async (req, res) => {
  res.json({
    source: "ERP_MOCK",
    lines: [
      { ref: "GL-9001", amount: 12500.5, date: new Date().toISOString(), memo: "ACH deposit — customer A" },
      { ref: "GL-9002", amount: -4200, date: new Date().toISOString(), memo: "Wire fee reversal" },
    ],
  });
});

erpRouter.post("/mock/sync", requireRole("ADMIN", "ANALYST"), async (req, res) => {
  const tenantId = req.auth!.tenantId;
  let ds = await prisma.dataSource.findFirst({ where: { tenantId, type: "ERP_MOCK" } });
  if (!ds) {
    ds = await prisma.dataSource.create({
      data: { tenantId, name: "Mock ERP", type: "ERP_MOCK", config: { endpoint: "internal" } },
    });
  }

  const lines = [
    {
      externalRef: `ERP-${Date.now()}-1`,
      amount: 9800,
      currency: "USD",
      postedAt: new Date(),
      description: "ERP cash receipt — batch",
      counterparty: "Customer B",
      source: TransactionSource.ERP,
      status: TransactionStatus.OPEN,
      category: "revenue",
      metadata: { connector: "mock" } as Prisma.InputJsonValue,
    },
    {
      externalRef: `ERP-${Date.now()}-2`,
      amount: -150,
      currency: "USD",
      postedAt: new Date(),
      description: "Bank service charge",
      counterparty: "Bank",
      source: TransactionSource.ERP,
      status: TransactionStatus.OPEN,
      category: "opex",
      metadata: { connector: "mock" } as Prisma.InputJsonValue,
    },
  ];

  for (const l of lines) {
    await prisma.transaction.create({ data: { tenantId, ...l } });
  }

  await prisma.dataSource.update({
    where: { id: ds.id },
    data: { lastSyncAt: new Date() },
  });

  await prisma.ingestionJob.create({
    data: {
      tenantId,
      dataSourceId: ds.id,
      status: "COMPLETED",
      recordsProcessed: lines.length,
      completedAt: new Date(),
    },
  });

  await writeAudit({
    tenantId,
    userId: req.auth!.sub,
    action: "ERP_MOCK_SYNC",
    resourceType: "DataSource",
    resourceId: ds.id,
    metadata: { records: lines.length },
  });

  res.json({ imported: lines.length, dataSourceId: ds.id });
});
