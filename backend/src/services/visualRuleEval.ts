import type { Transaction } from "@prisma/client";

export type VisualPredicate = {
  field: string;
  op: string;
  value: string | number;
};

export function transactionMatchesVisualPredicates(
  tx: Transaction,
  predicates: VisualPredicate[],
  combinator: "AND" | "OR"
): boolean {
  if (!predicates.length) return false;
  const results = predicates.map((p) => matchOne(tx, p));
  return combinator === "OR" ? results.some(Boolean) : results.every(Boolean);
}

function matchOne(tx: Transaction, p: VisualPredicate): boolean {
  if (p.field === "amount") {
    const left = Number(tx.amount);
    const right = Number(p.value);
    if (!Number.isFinite(left) || !Number.isFinite(right)) return false;
    switch (p.op) {
      case "gt":
        return left > right;
      case "lt":
        return left < right;
      case "gte":
        return left >= right;
      case "lte":
        return left <= right;
      case "eq":
        return left === right;
      case "neq":
        return left !== right;
      default:
        return false;
    }
  }

  if (p.field === "status" || p.field === "source") {
    const left = String(p.field === "status" ? tx.status : tx.source);
    const right = String(p.value);
    switch (p.op) {
      case "eq":
        return left === right;
      case "neq":
        return left !== right;
      default:
        return false;
    }
  }

  return false;
}
