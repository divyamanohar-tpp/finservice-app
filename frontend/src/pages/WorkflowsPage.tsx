import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../lib/api";
import { useAuth } from "../lib/auth";
import { DataTable, type Column } from "../components/DataTable";

type Rule = {
  id: string;
  name: string;
  triggerEvent: string;
  enabled: boolean;
};

type Task = {
  id: string;
  title: string;
  status: string;
  assignee: { name: string } | null;
};

export function WorkflowsPage() {
  const { canWrite } = useAuth();
  const [rules, setRules] = useState<Rule[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);

  async function refresh() {
    const [r, t] = await Promise.all([api.get<Rule[]>("/workflows/rules"), api.get<Task[]>("/workflows/tasks")]);
    setRules(r.data);
    setTasks(t.data);
  }

  useEffect(() => {
    void refresh();
  }, []);

  async function evaluate() {
    const { data } = await api.post<{ created: number }>("/workflows/evaluate");
    alert(`Created ${data.created} task(s).`);
    await refresh();
  }

  const ruleCols: Column<Rule>[] = [
    { key: "n", header: "Name", render: (r) => r.name },
    { key: "tr", header: "Trigger", render: (r) => r.triggerEvent },
    {
      key: "en",
      header: "Enabled",
      render: (r) => (r.enabled ? "Yes" : "No"),
    },
  ];

  const taskCols: Column<Task>[] = [
    { key: "t", header: "Task", render: (r) => r.title },
    { key: "a", header: "Assignee", render: (r) => r.assignee?.name ?? "—" },
    { key: "s", header: "Status", render: (r) => r.status },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-white">Workflows</h1>
          <p className="mt-1 text-sm text-zinc-500">Rules, approvals, and exception-driven tasks.</p>
        </div>
        {canWrite && (
          <div className="flex flex-wrap gap-2">
            <Link
              to="/workflows/builder"
              className="rounded-lg bg-[var(--color-accent)] px-4 py-2 text-sm font-semibold text-white"
            >
              Visual rule builder
            </Link>
            <button
              type="button"
              onClick={() => void evaluate()}
              className="rounded-lg border border-[var(--color-border)] bg-white px-4 py-2 text-sm font-medium dark:bg-zinc-900"
            >
              Evaluate rules
            </button>
          </div>
        )}
      </div>

      <section>
        <h2 className="mb-3 text-sm font-semibold text-zinc-900 dark:text-white">Rules</h2>
        <DataTable columns={ruleCols} rows={rules} />
      </section>

      <section>
        <h2 className="mb-3 text-sm font-semibold text-zinc-900 dark:text-white">Tasks</h2>
        <DataTable columns={taskCols} rows={tasks} />
      </section>
    </div>
  );
}
