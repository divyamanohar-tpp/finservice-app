import { Router } from "express";
import multer from "multer";
import { z } from "zod";
import { TransactionSource } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { writeAudit } from "../lib/audit.js";
import { parseCsvBuffer, parseXlsxBuffer, ingestNormalized } from "../services/ingestion.service.js";

export const ingestionRouter = Router();
ingestionRouter.use(requireAuth);

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024 } });

ingestionRouter.get("/sources", async (req, res) => {
  const tenantId = req.auth!.tenantId;
  const sources = await prisma.dataSource.findMany({ where: { tenantId } });
  res.json(sources);
});

ingestionRouter.post("/sources", requireRole("ADMIN", "ANALYST"), async (req, res) => {
  const tenantId = req.auth!.tenantId;
  const body = z
    .object({
      name: z.string(),
      type: z.enum(["CSV", "ERP_MOCK", "API"]),
      config: z.record(z.string(), z.any()).optional(),
    })
    .parse(req.body);
  const ds = await prisma.dataSource.create({
    data: { tenantId, name: body.name, type: body.type, config: body.config ?? undefined },
  });
  await writeAudit({
    tenantId,
    userId: req.auth!.sub,
    action: "DATASOURCE_CREATE",
    resourceType: "DataSource",
    resourceId: ds.id,
  });
  res.json(ds);
});

ingestionRouter.post("/upload", requireRole("ADMIN", "ANALYST"), upload.single("file"), async (req, res) => {
  const tenantId = req.auth!.tenantId;
  if (!req.file) return res.status(400).json({ error: "file required" });
  const mime = req.file.mimetype;
  let rows;
  try {
    if (mime.includes("csv") || req.file.originalname.endsWith(".csv")) {
      rows = parseCsvBuffer(req.file.buffer);
    } else {
      rows = parseXlsxBuffer(req.file.buffer);
    }
  } catch (e) {
    return res.status(400).json({ error: "Failed to parse file", detail: String(e) });
  }

  const n = await ingestNormalized(tenantId, TransactionSource.CSV, rows);
  await writeAudit({
    tenantId,
    userId: req.auth!.sub,
    action: "INGEST_FILE",
    resourceType: "IngestionJob",
    metadata: { records: n, name: req.file.originalname },
  });
  res.json({ recordsImported: n });
});

ingestionRouter.get("/jobs", async (req, res) => {
  const tenantId = req.auth!.tenantId;
  const jobs = await prisma.ingestionJob.findMany({
    where: { tenantId },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  res.json(jobs);
});
