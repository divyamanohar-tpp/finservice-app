import type { Edge, Node } from "@xyflow/react";

export type ConditionNodeData = {
  field: "amount" | "status" | "source";
  op: "gt" | "lt" | "eq" | "neq" | "gte" | "lte";
  value: string;
};

export type ThenNodeData = {
  assignTo: string;
  createTask: boolean;
};

export type IfStartData = Record<string, never>;
export type LogicAndData = Record<string, never>;

export type RuleBuilderNode = Node<ConditionNodeData | ThenNodeData | IfStartData | LogicAndData>;

export type SerializedVisualRule = {
  combinator: "AND" | "OR";
  predicates: { field: string; op: string; value: string | number }[];
  flow: { nodes: Node[]; edges: Edge[] };
};

export function defaultExampleFlow(): { nodes: RuleBuilderNode[]; edges: Edge[] } {
  return {
    nodes: [
      {
        id: "if-start",
        type: "ifStart",
        position: { x: 40, y: 160 },
        data: {},
      },
      {
        id: "cond-amt",
        type: "condition",
        position: { x: 220, y: 80 },
        data: { field: "amount", op: "gt", value: "10000" },
      },
      {
        id: "cond-status",
        type: "condition",
        position: { x: 220, y: 260 },
        data: { field: "status", op: "eq", value: "OPEN" },
      },
      {
        id: "logic-and",
        type: "logicAnd",
        position: { x: 460, y: 160 },
        data: {},
      },
      {
        id: "then-1",
        type: "thenAction",
        position: { x: 680, y: 150 },
        data: { assignTo: "Analyst queue", createTask: true },
      },
    ],
    edges: [
      { id: "e-if-1", source: "if-start", target: "cond-amt" },
      { id: "e-if-2", source: "if-start", target: "cond-status" },
      { id: "e-a1", source: "cond-amt", target: "logic-and", targetHandle: "in1" },
      { id: "e-a2", source: "cond-status", target: "logic-and", targetHandle: "in2" },
      { id: "e-t", source: "logic-and", target: "then-1" },
    ],
  };
}
