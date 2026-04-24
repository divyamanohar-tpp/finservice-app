import "dotenv/config";
import bcrypt from "bcryptjs";
import {
  PrismaClient,
  UserRole,
  TransactionSource,
  TransactionStatus,
  InvoiceStatus,
  MatchMethod,
  MatchStatus,
} from "@prisma/client";
import { buildFinancialStatements } from "../src/services/reporting.service.js";

const prisma = new PrismaClient();

async function main() {
  await prisma.matchLine.deleteMany();
  await prisma.matchGroup.deleteMany();
  await prisma.reminderLog.deleteMany();
  await prisma.payment.deleteMany();
  await prisma.invoice.deleteMany();
  await prisma.transaction.deleteMany();
  await prisma.ingestionJob.deleteMany();
  await prisma.dataSource.deleteMany();
  await prisma.reportSnapshot.deleteMany();
  await prisma.workflowTask.deleteMany();
  await prisma.workflowRule.deleteMany();
  await prisma.auditLog.deleteMany();
  await prisma.user.deleteMany();
  await prisma.tenant.deleteMany();

  const tenant = await prisma.tenant.create({
    data: { name: "Northwind Finance (Demo)" },
  });

  const passwordHash = await bcrypt.hash("demo1234", 10);
  const admin = await prisma.user.create({
    data: {
      tenantId: tenant.id,
      email: "admin@demo.local",
      passwordHash,
      name: "Alex Admin",
      role: UserRole.ADMIN,
    },
  });
  const analyst = await prisma.user.create({
    data: {
      tenantId: tenant.id,
      email: "analyst@demo.local",
      passwordHash,
      name: "Sam Analyst",
      role: UserRole.ANALYST,
    },
  });
  await prisma.user.create({
    data: {
      tenantId: tenant.id,
      email: "viewer@demo.local",
      passwordHash,
      name: "Vic Viewer",
      role: UserRole.VIEWER,
    },
  });

  const ds = await prisma.dataSource.create({
    data: { tenantId: tenant.id, name: "Primary ERP (Mock)", type: "ERP_MOCK", config: {} },
  });

  const bankBatch = await prisma.transaction.createMany({
    data: [
      {
        tenantId: tenant.id,
        externalRef: "BNK-77821",
        amount: 12500.5,
        currency: "USD",
        postedAt: new Date("2026-04-01"),
        description: "ACH deposit — customer A remittance",
        counterparty: "Customer A",
        source: TransactionSource.BANK,
        status: TransactionStatus.OPEN,
        category: "cash",
      },
      {
        tenantId: tenant.id,
        externalRef: "BNK-77822",
        amount: 50250,
        currency: "USD",
        postedAt: new Date("2026-04-03"),
        description: "Wire receipt — enterprise contract",
        counterparty: "Enterprise Co",
        source: TransactionSource.BANK,
        status: TransactionStatus.OPEN,
        category: "cash",
      },
      {
        tenantId: tenant.id,
        externalRef: "BNK-77823",
        amount: -9800,
        currency: "USD",
        postedAt: new Date("2026-04-04"),
        description: "Outgoing wire — vendor prepayment",
        counterparty: "Vendor X",
        source: TransactionSource.BANK,
        status: TransactionStatus.OPEN,
        category: "cash",
      },
    ],
  });

  await prisma.transaction.createMany({
    data: [
      {
        tenantId: tenant.id,
        externalRef: "GL-44102",
        amount: 12500.5,
        currency: "USD",
        postedAt: new Date("2026-04-02"),
        description: "Cash receipt — customer A (ACH)",
        counterparty: "Customer A",
        source: TransactionSource.LEDGER,
        status: TransactionStatus.OPEN,
        category: "revenue",
      },
      {
        tenantId: tenant.id,
        externalRef: "GL-44110",
        amount: 50000,
        currency: "USD",
        postedAt: new Date("2026-04-03"),
        description: "Recognized revenue — enterprise milestone 1",
        counterparty: "Enterprise Co",
        source: TransactionSource.LEDGER,
        status: TransactionStatus.OPEN,
        category: "revenue",
      },
      {
        tenantId: tenant.id,
        externalRef: "GL-44111",
        amount: 250,
        currency: "USD",
        postedAt: new Date("2026-04-03"),
        description: "FX rounding on enterprise receipt",
        counterparty: "Enterprise Co",
        source: TransactionSource.LEDGER,
        status: TransactionStatus.OPEN,
        category: "revenue",
      },
      {
        tenantId: tenant.id,
        externalRef: "GL-88201",
        amount: -9800,
        currency: "USD",
        postedAt: new Date("2026-04-04"),
        description: "AP disbursement — vendor prepayment",
        counterparty: "Vendor X",
        source: TransactionSource.LEDGER,
        status: TransactionStatus.OPEN,
        category: "cogs",
      },
      {
        tenantId: tenant.id,
        externalRef: "GL-77001",
        amount: 250000,
        currency: "USD",
        postedAt: new Date("2026-03-10"),
        description: "Anomalous test posting — manual review",
        counterparty: "Unknown",
        source: TransactionSource.LEDGER,
        status: TransactionStatus.EXCEPTION,
        category: "opex",
      },
    ],
  });

  const inv1 = await prisma.invoice.create({
    data: {
      tenantId: tenant.id,
      customerId: "CUST-001",
      customerName: "Customer A",
      number: "INV-2404-001",
      issueDate: new Date("2026-03-15"),
      dueDate: new Date("2026-04-14"),
      amount: 12500.5,
      paidAmount: 0,
      currency: "USD",
      status: InvoiceStatus.OPEN,
      riskScore: 0.22,
    },
  });
  await prisma.invoice.create({
    data: {
      tenantId: tenant.id,
      customerId: "CUST-002",
      customerName: "Enterprise Co",
      number: "INV-2404-002",
      issueDate: new Date("2026-03-20"),
      dueDate: new Date("2026-04-19"),
      amount: 50250,
      paidAmount: 10000,
      currency: "USD",
      status: InvoiceStatus.PARTIAL,
      riskScore: 0.35,
    },
  });
  await prisma.invoice.create({
    data: {
      tenantId: tenant.id,
      customerId: "CUST-003",
      customerName: "Late Payer LLC",
      number: "INV-2401-099",
      issueDate: new Date("2026-01-05"),
      dueDate: new Date("2026-02-04"),
      amount: 8800,
      paidAmount: 0,
      currency: "USD",
      status: InvoiceStatus.OVERDUE,
      riskScore: 0.78,
    },
  });

  await prisma.workflowRule.create({
    data: {
      tenantId: tenant.id,
      name: "Large unmatched bank lines",
      description: "Create review tasks for open bank transactions above threshold",
      triggerEvent: "UNMATCHED_LARGE",
      conditions: { minAmount: 10000, source: "BANK" },
      actions: { createTask: true, assignPool: "ANALYSTS" },
      enabled: true,
    },
  });

  await prisma.workflowTask.create({
    data: {
      tenantId: tenant.id,
      title: "Review anomalous GL posting GL-77001",
      description: "Exception queue — amount exceeds policy threshold",
      assigneeId: analyst.id,
      payload: { transactionRef: "GL-77001" },
    },
  });

  const txs = await prisma.transaction.findMany({ where: { tenantId: tenant.id } });
  const b = txs.find((t) => t.externalRef === "BNK-77821");
  const l = txs.find((t) => t.externalRef === "GL-44102");
  if (b && l) {
    const group = await prisma.matchGroup.create({
      data: {
        tenantId: tenant.id,
        confidence: 0.94,
        method: MatchMethod.AI_SUGGESTED,
        status: MatchStatus.SUGGESTED,
        notes: "Embedding-style narrative match (demo)",
      },
    });
    await prisma.matchLine.createMany({
      data: [
        { matchGroupId: group.id, transactionId: b.id },
        { matchGroupId: group.id, transactionId: l.id },
      ],
    });
  }

  await prisma.auditLog.create({
    data: {
      tenantId: tenant.id,
      userId: admin.id,
      action: "SEED",
      resourceType: "Tenant",
      resourceId: tenant.id,
      metadata: { message: "Database seeded for demo" },
    },
  });

  await prisma.ingestionJob.create({
    data: {
      tenantId: tenant.id,
      dataSourceId: ds.id,
      status: "COMPLETED",
      recordsProcessed: bankBatch.count + 5,
      completedAt: new Date(),
    },
  });

  // Seed reminder for demo invoice
  await prisma.reminderLog.create({
    data: {
      tenantId: tenant.id,
      invoiceId: inv1.id,
      channel: "EMAIL_SIMULATED",
      body: "Friendly reminder: INV-2404-001 is due soon.",
    },
  });

  const periodEnd = new Date("2026-04-24");
  const periodStart = new Date("2026-03-01");
  await buildFinancialStatements({
    tenantId: tenant.id,
    entityName: "Consolidated",
    periodStart,
    periodEnd,
    createdById: admin.id,
  });

  console.log("Seed complete.");
  console.log("  Tenant:", tenant.name);
  console.log("  Logins: admin@demo.local / analyst@demo.local / viewer@demo.local — password: demo1234");
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
