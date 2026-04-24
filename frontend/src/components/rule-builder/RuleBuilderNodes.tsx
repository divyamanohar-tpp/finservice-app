import { Handle, Position, type NodeProps, useReactFlow } from "@xyflow/react";
import type { ConditionNodeData, ThenNodeData } from "./types";

const fieldLabels: Record<ConditionNodeData["field"], string> = {
  amount: "Amount",
  status: "Status",
  source: "Source",
};

const opLabels: Record<ConditionNodeData["op"], string> = {
  gt: ">",
  lt: "<",
  eq: "=",
  neq: "≠",
  gte: "≥",
  lte: "≤",
};

export function IfStartNode(_props: NodeProps) {
  return (
    <div className="min-w-[100px] rounded-xl border-2 border-indigo-400 bg-indigo-50 px-4 py-3 text-center shadow-sm dark:border-indigo-500 dark:bg-indigo-950/60">
      <div className="text-[10px] font-bold uppercase tracking-widest text-indigo-600 dark:text-indigo-300">If</div>
      <div className="mt-1 text-xs font-medium text-indigo-900 dark:text-indigo-100">Start</div>
      <Handle type="source" position={Position.Right} className="!size-3 !border-2 !bg-indigo-500" />
    </div>
  );
}

export function ConditionNode({ id, data }: NodeProps) {
  const d = data as ConditionNodeData;
  const { setNodes } = useReactFlow();

  const patch = (partial: Partial<ConditionNodeData>) => {
    setNodes((nds) =>
      nds.map((n) => (n.id === id ? { ...n, data: { ...(n.data as ConditionNodeData), ...partial } } : n))
    );
  };

  return (
    <div className="min-w-[220px] rounded-xl border border-zinc-200 bg-white px-3 py-2 shadow-md dark:border-zinc-600 dark:bg-zinc-900">
      <Handle type="target" position={Position.Left} className="!size-3 !border-2 !bg-zinc-400" />
      <div className="text-[10px] font-semibold uppercase tracking-wide text-zinc-500">Condition</div>
      <div className="mt-2 flex flex-wrap items-center gap-1 text-xs">
        <select
          className="max-w-[88px] rounded border border-zinc-200 bg-zinc-50 px-1 py-0.5 dark:border-zinc-600 dark:bg-zinc-800"
          value={d.field}
          onChange={(e) => patch({ field: e.target.value as ConditionNodeData["field"] })}
        >
          {(Object.keys(fieldLabels) as ConditionNodeData["field"][]).map((f) => (
            <option key={f} value={f}>
              {fieldLabels[f]}
            </option>
          ))}
        </select>
        <select
          className="w-12 rounded border border-zinc-200 bg-zinc-50 px-0.5 py-0.5 dark:border-zinc-600 dark:bg-zinc-800"
          value={d.op}
          onChange={(e) => patch({ op: e.target.value as ConditionNodeData["op"] })}
        >
          {(Object.keys(opLabels) as ConditionNodeData["op"][]).map((o) => (
            <option key={o} value={o}>
              {opLabels[o]}
            </option>
          ))}
        </select>
        <input
          className="w-24 rounded border border-zinc-200 bg-white px-1 py-0.5 font-mono dark:border-zinc-600 dark:bg-zinc-950"
          value={d.value}
          onChange={(e) => patch({ value: e.target.value })}
          placeholder="value"
        />
      </div>
      <Handle type="source" position={Position.Right} className="!size-3 !border-2 !bg-emerald-500" />
    </div>
  );
}

export function LogicAndNode(_props: NodeProps) {
  return (
    <div className="flex min-w-[72px] flex-col items-center rounded-lg border border-amber-300 bg-amber-50 px-2 py-3 shadow-sm dark:border-amber-600 dark:bg-amber-950/50">
      <Handle id="in1" type="target" position={Position.Left} style={{ top: "28%" }} className="!size-2.5 !bg-amber-500" />
      <Handle id="in2" type="target" position={Position.Left} style={{ top: "72%" }} className="!size-2.5 !bg-amber-500" />
      <span className="text-xs font-bold text-amber-900 dark:text-amber-200">AND</span>
      <Handle type="source" position={Position.Right} className="!size-3 !border-2 !bg-amber-500" />
    </div>
  );
}

export function ThenActionNode({ id, data }: NodeProps) {
  const d = data as ThenNodeData;
  const { setNodes } = useReactFlow();

  const patch = (partial: Partial<ThenNodeData>) => {
    setNodes((nds) =>
      nds.map((n) => (n.id === id ? { ...n, data: { ...(n.data as ThenNodeData), ...partial } } : n))
    );
  };

  return (
    <div className="min-w-[240px] rounded-xl border-2 border-emerald-500 bg-emerald-50 px-3 py-2 shadow-md dark:border-emerald-600 dark:bg-emerald-950/50">
      <Handle type="target" position={Position.Left} className="!size-3 !border-2 !bg-emerald-500" />
      <div className="text-[10px] font-bold uppercase tracking-widest text-emerald-700 dark:text-emerald-300">Then</div>
      <label className="mt-2 block text-[10px] font-medium text-zinc-600 dark:text-zinc-400">Assign to</label>
      <input
        className="mt-0.5 w-full rounded border border-emerald-200 bg-white px-2 py-1 text-xs dark:border-emerald-800 dark:bg-zinc-950"
        value={d.assignTo}
        onChange={(e) => patch({ assignTo: e.target.value })}
        placeholder="User or queue name"
      />
      <label className="mt-2 flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300">
        <input type="checkbox" checked={d.createTask} onChange={(e) => patch({ createTask: e.target.checked })} />
        Create workflow task
      </label>
    </div>
  );
}

export const ruleBuilderNodeTypes = {
  ifStart: IfStartNode,
  condition: ConditionNode,
  logicAnd: LogicAndNode,
  thenAction: ThenActionNode,
};
