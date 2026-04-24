import { useCallback, useMemo, useRef, useState, type DragEvent } from "react";
import { Link } from "react-router-dom";
import {
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  addEdge,
  useEdgesState,
  useNodesState,
  useReactFlow,
  type Connection,
  type Edge,
  type Node,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { ArrowLeft, GripVertical } from "lucide-react";
import api from "../lib/api";
import { useAuth } from "../lib/auth";
import { ruleBuilderNodeTypes } from "../components/rule-builder/RuleBuilderNodes";
import { defaultExampleFlow } from "../components/rule-builder/types";
import { getThenPayload, serializeVisualRule } from "../components/rule-builder/serialize";

const DND = "application/reactflow";

function paletteItem(type: keyof typeof ruleBuilderNodeTypes, label: string, hint: string) {
  return (
    <div
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData(DND, type);
        e.dataTransfer.effectAllowed = "move";
      }}
      className="flex cursor-grab items-center gap-2 rounded-lg border border-[var(--color-border)] bg-white px-3 py-2 text-sm shadow-sm active:cursor-grabbing dark:bg-zinc-900"
    >
      <GripVertical className="size-4 shrink-0 text-zinc-400" />
      <div>
        <div className="font-medium text-zinc-900 dark:text-zinc-100">{label}</div>
        <div className="text-[11px] text-zinc-500">{hint}</div>
      </div>
    </div>
  );
}

function defaultData(type: string): Record<string, unknown> {
  switch (type) {
    case "ifStart":
      return {};
    case "condition":
      return { field: "amount", op: "gt", value: "0" };
    case "logicAnd":
      return {};
    case "thenAction":
      return { assignTo: "", createTask: true };
    default:
      return {};
  }
}

function RuleBuilderBody() {
  const { canWrite } = useAuth();
  const example = useMemo(() => defaultExampleFlow(), []);
  const initialRef = useRef(example);
  const [ruleName, setRuleName] = useState("Large unmatched → assign to analyst");
  const [nodes, setNodes, onNodesChange] = useNodesState(example.nodes as Node[]);
  const [edges, setEdges, onEdgesChange] = useEdgesState(example.edges as Edge[]);
  const { screenToFlowPosition } = useReactFlow();

  const onConnect = useCallback(
    (params: Connection) => setEdges((eds) => addEdge({ ...params, animated: true }, eds)),
    [setEdges]
  );

  const onDragOver = useCallback((e: DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
  }, []);

  const onDrop = useCallback(
    (e: DragEvent) => {
      e.preventDefault();
      const type = e.dataTransfer.getData(DND);
      if (!type || !(type in ruleBuilderNodeTypes)) return;
      if (type === "ifStart" && nodes.some((n) => n.type === "ifStart")) return;

      const position = screenToFlowPosition({ x: e.clientX, y: e.clientY });
      const id = `${type}-${crypto.randomUUID().slice(0, 8)}`;
      setNodes((nds) =>
        nds.concat({
          id,
          type,
          position,
          data: defaultData(type),
        })
      );
    },
    [screenToFlowPosition, setNodes, nodes]
  );

  const reset = useCallback(() => {
    const { nodes: n, edges: ed } = initialRef.current;
    setNodes(n as Node[]);
    setEdges(ed as Edge[]);
  }, [setNodes, setEdges]);

  const save = useCallback(async () => {
    if (!canWrite) return;
    try {
      const serialized = serializeVisualRule(nodes, edges);
      const then = getThenPayload(nodes);
      await api.post("/workflows/rules", {
        name: ruleName.trim() || "Visual rule",
        description: "Created from visual rule builder",
        triggerEvent: "VISUAL_RULE",
        conditions: {
          combinator: serialized.combinator,
          predicates: serialized.predicates,
          flow: serialized.flow,
        },
        actions: {
          createTask: then.createTask,
          assignToName: then.assignTo || "Unassigned",
        },
        enabled: false,
      });
      alert("Rule saved (disabled by default). Enable it on the Workflows page when ready.");
    } catch (err) {
      alert(err instanceof Error ? err.message : "Could not save rule");
    }
  }, [canWrite, nodes, edges, ruleName]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <Link
            to="/workflows"
            className="inline-flex items-center gap-1 text-sm font-medium text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
          >
            <ArrowLeft className="size-4" />
            Workflows
          </Link>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-zinc-900 dark:text-white">
            Visual rule builder
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-zinc-500">
            Drag blocks onto the canvas. Wire <strong className="text-zinc-700 dark:text-zinc-300">IF</strong> conditions
            through <strong className="text-zinc-700 dark:text-zinc-300">AND</strong> into <strong className="text-zinc-700 dark:text-zinc-300">THEN</strong> actions.
            Example: amount &gt; 10,000 and status OPEN (unmatched) → assign and create task.
          </p>
        </div>
      </div>

      {canWrite ? (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label className="text-xs font-medium text-zinc-500">Rule name</label>
            <input
              className="mt-1 w-full max-w-md rounded-lg border border-[var(--color-border)] bg-white px-3 py-2 text-sm dark:bg-zinc-950"
              value={ruleName}
              onChange={(e) => setRuleName(e.target.value)}
            />
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={reset}
              className="rounded-lg border border-[var(--color-border)] bg-white px-4 py-2 text-sm font-medium dark:bg-zinc-900"
            >
              Reset example
            </button>
            <button
              type="button"
              onClick={() => void save()}
              className="rounded-lg bg-[var(--color-accent)] px-4 py-2 text-sm font-semibold text-white"
            >
              Save rule
            </button>
          </div>
        </div>
      ) : (
        <p className="text-sm text-amber-700 dark:text-amber-400">
          View only — sign in as analyst or admin to edit and save.
        </p>
      )}

      <div className="flex min-h-[min(680px,calc(100vh-14rem))] flex-col gap-4 lg:flex-row">
        <aside className="flex w-full shrink-0 flex-col gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-2)] p-4 lg:w-56">
          <div className="text-xs font-semibold uppercase tracking-wide text-zinc-500">Drag onto canvas</div>
          {paletteItem("ifStart", "IF start", "One per flow")}
          {paletteItem("condition", "Condition", "Field · operator · value")}
          {paletteItem("logicAnd", "AND", "Merge two branches")}
          {paletteItem("thenAction", "THEN", "Assign + task")}
          <p className="mt-2 text-[11px] leading-relaxed text-zinc-500">
            Connect handles: drag from a node&apos;s right dot to another&apos;s left dot. AND has two left inputs.
          </p>
        </aside>

        <div className="min-h-[420px] flex-1">
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onDrop={onDrop}
            onDragOver={onDragOver}
            nodeTypes={ruleBuilderNodeTypes}
            nodesDraggable={canWrite}
            nodesConnectable={canWrite}
            elementsSelectable={canWrite}
            fitView
            fitViewOptions={{ padding: 0.2 }}
            className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-2)] dark:bg-zinc-950"
            proOptions={{ hideAttribution: true }}
          >
            <Background gap={16} />
            <Controls />
            <MiniMap
              zoomable
              pannable
              className="!rounded-lg !border !border-zinc-200 dark:!border-zinc-700"
              maskColor="rgba(0,0,0,0.06)"
            />
          </ReactFlow>
        </div>
      </div>
    </div>
  );
}

export function RuleBuilderPage() {
  return (
    <ReactFlowProvider>
      <RuleBuilderBody />
    </ReactFlowProvider>
  );
}
