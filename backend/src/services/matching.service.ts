import {
  MatchMethod,
  MatchStatus,
  Prisma,
  TransactionSource,
  TransactionStatus,
} from "@prisma/client";
import { prisma } from "../lib/prisma.js";

type Suggestion = {
  transactionIds: string[];
  confidence: number;
  method: MatchMethod;
  rationale: string;
};

/** Rule-based: pair BANK with LEDGER where amount matches and dates within 3 days */
export async function runRuleSuggestions(tenantId: string): Promise<Suggestion[]> {
  const open = await prisma.transaction.findMany({
    where: { tenantId, status: { in: [TransactionStatus.OPEN, TransactionStatus.REVIEW] } },
    orderBy: { postedAt: "desc" },
  });

  const bank = open.filter((t) => t.source === TransactionSource.BANK);
  const ledger = open.filter((t) => t.source === TransactionSource.LEDGER);

  const suggestions: Suggestion[] = [];
  const used = new Set<string>();

  for (const b of bank) {
    if (used.has(b.id)) continue;
    const bAmt = Number(b.amount);
    for (const l of ledger) {
      if (used.has(l.id)) continue;
      const lAmt = Number(l.amount);
      if (Math.abs(bAmt - lAmt) > 0.01) continue;
      const days = Math.abs(b.postedAt.getTime() - l.postedAt.getTime()) / (1000 * 60 * 60 * 24);
      if (days > 3) continue;
      const conf = Math.max(0.65, 1 - days / 10);
      suggestions.push({
        transactionIds: [b.id, l.id],
        confidence: conf,
        method: MatchMethod.RULE_BASED,
        rationale: `Amount ${bAmt} matches within ${days.toFixed(1)}d window`,
      });
      used.add(b.id);
      used.add(l.id);
      break;
    }
  }

  // 1:N: single bank split across two ledger lines (sum match)
  const remainingBank = bank.filter((t) => !used.has(t.id));
  const remainingLedger = ledger.filter((t) => !used.has(t.id));
  for (const b of remainingBank) {
    const target = Number(b.amount);
    for (let i = 0; i < remainingLedger.length; i++) {
      for (let j = i + 1; j < remainingLedger.length; j++) {
        const a = remainingLedger[i];
        const c = remainingLedger[j];
        if (used.has(a.id) || used.has(c.id)) continue;
        if (Math.abs(Number(a.amount) + Number(c.amount) - target) < 0.02) {
          suggestions.push({
            transactionIds: [b.id, a.id, c.id],
            confidence: 0.72,
            method: MatchMethod.RULE_BASED,
            rationale: "Composite ledger sum equals bank line",
          });
          used.add(b.id);
          used.add(a.id);
          used.add(c.id);
        }
      }
    }
  }

  return suggestions;
}

export async function persistMatchGroup(
  tenantId: string,
  suggestion: Suggestion,
  status: MatchStatus = MatchStatus.SUGGESTED
) {
  return prisma.$transaction(async (tx) => {
    const group = await tx.matchGroup.create({
      data: {
        tenantId,
        confidence: suggestion.confidence,
        method: suggestion.method,
        status,
        lines: {
          create: suggestion.transactionIds.map((transactionId) => ({ transactionId })),
        },
      },
      include: { lines: true },
    });

    if (status === MatchStatus.CONFIRMED) {
      await tx.transaction.updateMany({
        where: { id: { in: suggestion.transactionIds }, tenantId },
        data: { status: TransactionStatus.MATCHED },
      });
    } else if (status === MatchStatus.SUGGESTED) {
      await tx.transaction.updateMany({
        where: { id: { in: suggestion.transactionIds }, tenantId },
        data: { status: TransactionStatus.REVIEW },
      });
    }

    return group;
  });
}

/** AI-assisted: boost confidence when descriptions are similar (embedding-free heuristic) */
export function aiBoostConfidence(
  txs: { id: string; description: string }[],
  base: number
): number {
  if (txs.length < 2) return base;
  const norm = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length > 2);
  const a = new Set(norm(txs[0].description));
  let overlap = 0;
  for (let i = 1; i < txs.length; i++) {
    const b = new Set(norm(txs[i].description));
    overlap += [...a].filter((x) => b.has(x)).length;
  }
  const boost = Math.min(0.2, overlap * 0.03);
  return Math.min(0.99, base + boost);
}

export async function flagAnomalies(tenantId: string) {
  const txs = await prisma.transaction.findMany({ where: { tenantId } });
  if (!txs.length) return;
  const amounts = txs.map((t) => Math.abs(Number(t.amount)));
  const mean = amounts.reduce((s, x) => s + x, 0) / amounts.length;
  const std = Math.sqrt(
    amounts.reduce((s, x) => s + (x - mean) ** 2, 0) / Math.max(1, amounts.length - 1)
  ) || 1;

  for (const t of txs) {
    const z = Math.abs((Math.abs(Number(t.amount)) - mean) / std);
    const score = Math.min(1, z / 4);
    await prisma.transaction.update({
      where: { id: t.id },
      data: { anomalyScore: score, metadata: { ...(t.metadata as object), zScore: z } as Prisma.InputJsonValue },
    });
    if (z > 3 && t.status === TransactionStatus.OPEN) {
      await prisma.transaction.update({
        where: { id: t.id },
        data: { status: TransactionStatus.EXCEPTION },
      });
    }
  }
}
