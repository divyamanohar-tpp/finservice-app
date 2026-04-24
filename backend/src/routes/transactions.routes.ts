import { Router } from "express";
import { z } from "zod";
import { Prisma, TransactionStatus, TransactionSource } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { writeAudit } from "../lib/audit.js";
import { nlToFilters } from "../services/ai.service.js";

export const transactionsRouter = Router();
transactionsRouter.use(requireAuth);

transactionsRouter.get("/", async (req, res) => {
  const tenantId = req.auth!.tenantId;
  const q = z
    .object({
      status: z.nativeEnum(TransactionStatus).optional(),
      source: z.nativeEnum(TransactionSource).optional(),
      minAmount: z.coerce.number().optional(),
      maxAmount: z.coerce.number().optional(),
      search: z.string().optional(),
      take: z.coerce.number().max(200).default(50),
      skip: z.coerce.number().default(0),
    })
    .parse(req.query);

  const where: Prisma.TransactionWhereInput = { tenantId };
  if (q.status) where.status = q.status;
  if (q.source) where.source = q.source;
  if (q.minAmount !== undefined || q.maxAmount !== undefined) {
    where.amount = {};
    if (q.minAmount !== undefined) where.amount.gte = q.minAmount;
    if (q.maxAmount !== undefined) where.amount.lte = q.maxAmount;
  }
  if (q.search) {
    where.OR = [
      { description: { contains: q.search, mode: "insensitive" } },
      { counterparty: { contains: q.search, mode: "insensitive" } },
      { externalRef: { contains: q.search, mode: "insensitive" } },
    ];
  }

  const [items, total] = await Promise.all([
    prisma.transaction.findMany({ where, orderBy: { postedAt: "desc" }, take: q.take, skip: q.skip }),
    prisma.transaction.count({ where }),
  ]);
  res.json({ items, total });
});

transactionsRouter.post("/nl-query", requireRole("ADMIN", "ANALYST"), async (req, res) => {
  const tenantId = req.auth!.tenantId;
  const { query } = z.object({ query: z.string() }).parse(req.body);
  const filters = await nlToFilters(query);
  const where: Prisma.TransactionWhereInput = { tenantId };
  if (filters.status) where.status = filters.status as TransactionStatus;
  if (filters.source) where.source = filters.source as TransactionSource;
  const amountFilter: Prisma.DecimalFilter = {};
  if (typeof filters.minAmount === "number") amountFilter.gte = filters.minAmount;
  if (typeof filters.maxAmount === "number") amountFilter.lte = filters.maxAmount;
  if (Object.keys(amountFilter).length) where.amount = amountFilter;

  const items = await prisma.transaction.findMany({
    where,
    orderBy: { postedAt: "desc" },
    take: 100,
  });
  await writeAudit({
    tenantId,
    userId: req.auth!.sub,
    action: "NL_QUERY",
    resourceType: "Transaction",
    metadata: { query, filters } as Prisma.InputJsonValue,
  });
  res.json({ filters, items });
});

transactionsRouter.patch("/:id/classify", requireRole("ADMIN", "ANALYST"), async (req, res) => {
  const tenantId = req.auth!.tenantId;
  const id = String(req.params.id);
  const { category } = z.object({ category: z.string() }).parse(req.body);
  const tx = await prisma.transaction.update({
    where: { id, tenantId },
    data: { category },
  });
  await writeAudit({
    tenantId,
    userId: req.auth!.sub,
    action: "CLASSIFY",
    resourceType: "Transaction",
    resourceId: id,
    metadata: { category },
  });
  res.json(tx);
});
