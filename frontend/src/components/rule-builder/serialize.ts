import type { Edge, Node } from "@xyflow/react";
import type { ConditionNodeData, SerializedVisualRule, ThenNodeData } from "./types";

function collectConditionData(nodes: Node[], edges: Edge[], targetId: string, visited = new Set<string>()): ConditionNodeData[] {
  if (visited.has(targetId)) return [];
  visited.add(targetId);
  const incoming = edges.filter((e) => e.target === targetId);
  const out: ConditionNodeData[] = [];
  for (const e of incoming) {
    const src = nodes.find((n) => n.id === e.source);
    if (!src) continue;
    if (src.type === "condition") {
      out.push(src.data as ConditionNodeData);
    } else if (src.type !== "ifStart") {
      out.push(...collectConditionData(nodes, edges, src.id, visited));
    }
  }
  return out;
}

function coerceValue(field: string, value: string): string | number {
  if (field === "amount") {
    const n = Number(String(value).replace(/,/g, ""));
    return Number.isFinite(n) ? n : value;
  }
  return value;
}

export function serializeVisualRule(nodes: Node[], edges: Edge[]): SerializedVisualRule {
  const thenNode = nodes.find((n) => n.type === "thenAction");
  if (!thenNode) throw new Error("Add a THEN block to save the rule.");

  const rawConds = collectConditionData(nodes, edges, thenNode.id);
  const predicates = rawConds.map((c) => ({
    field: c.field,
    op: c.op,
    value: coerceValue(c.field, c.value),
  }));

  if (!predicates.length) throw new Error("Connect at least one IF condition to the THEN block.");

  const hasAnd = nodes.some((n) => n.type === "logicAnd");
  const combinator: "AND" | "OR" = hasAnd ? "AND" : "AND";

  return {
    combinator,
    predicates,
    flow: {
      nodes: JSON.parse(JSON.stringify(nodes)) as Node[],
      edges: JSON.parse(JSON.stringify(edges)) as Edge[],
    },
  };
}

export function getThenPayload(nodes: Node[]): ThenNodeData {
  const thenNode = nodes.find((n) => n.type === "thenAction");
  return (thenNode?.data as ThenNodeData) ?? { assignTo: "", createTask: true };
}
