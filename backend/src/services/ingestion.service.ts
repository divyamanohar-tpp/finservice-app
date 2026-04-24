import { parse } from "csv-parse/sync";
import * as XLSX from "xlsx";
import { TransactionSource, TransactionStatus, Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma.js";

export type NormalizedRow = {
  externalRef?: string;
  amount: number;
  currency: string;
  postedAt: Date;
  description: string;
  counterparty?: string;
  category?: string;
};

function pick(row: Record<string, string>, keys: string[]): string | undefined {
  const lower = Object.fromEntries(Object.entries(row).map(([k, v]) => [k.toLowerCase().trim(), v]));
  for (const k of keys) {
    const v = lower[k.toLowerCase()];
    if (v !== undefined && v !== "") return v;
  }
  return undefined;
}

export function normalizeRow(raw: Record<string, string>): NormalizedRow | null {
  const amountStr =
    pick(raw, ["amount", "value", "debit", "credit", "total"])?.replace(/[$,]/g, "") ?? "";
  const amount = Number(amountStr);
  if (!Number.isFinite(amount)) return null;
  const dateStr = pick(raw, ["date", "postedat", "posting date", "txn date", "transaction date"]);
  const postedAt = dateStr ? new Date(dateStr) : new Date();
  if (Number.isNaN(postedAt.getTime())) return null;
  return {
    externalRef: pick(raw, ["id", "ref", "reference", "externalref", "txn id"]),
    amount,
    currency: pick(raw, ["currency", "ccy"]) ?? "USD",
    postedAt,
    description: pick(raw, ["description", "memo", "narrative", "details"]) ?? "(no description)",
    counterparty: pick(raw, ["counterparty", "vendor", "customer", "payee", "payer"]),
    category: pick(raw, ["category", "gl", "account"]),
  };
}

export async function ingestNormalized(
  tenantId: string,
  source: TransactionSource,
  rows: NormalizedRow[],
  dataSourceId?: string
) {
  let n = 0;
  for (const r of rows) {
    await prisma.transaction.create({
      data: {
        tenantId,
        externalRef: r.externalRef,
        amount: r.amount,
        currency: r.currency,
        postedAt: r.postedAt,
        description: r.description,
        counterparty: r.counterparty,
        source,
        status: TransactionStatus.OPEN,
        category: r.category,
        metadata: { ingestedFrom: source } as Prisma.InputJsonValue,
      },
    });
    n++;
  }
  await prisma.ingestionJob.create({
    data: {
      tenantId,
      dataSourceId,
      status: "COMPLETED",
      recordsProcessed: n,
      completedAt: new Date(),
    },
  });
  return n;
}

export function parseCsvBuffer(buf: Buffer): NormalizedRow[] {
  const records = parse(buf, { columns: true, skip_empty_lines: true, trim: true }) as Record<
    string,
    string
  >[];
  return records.map(normalizeRow).filter(Boolean) as NormalizedRow[];
}

export function parseXlsxBuffer(buf: Buffer): NormalizedRow[] {
  const wb = XLSX.read(buf, { type: "buffer" });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const json = XLSX.utils.sheet_to_json<Record<string, string>>(sheet, { defval: "" });
  return json.map(normalizeRow).filter(Boolean) as NormalizedRow[];
}
