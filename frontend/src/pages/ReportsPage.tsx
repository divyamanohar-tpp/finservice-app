import { useEffect, useState } from "react";
import api from "../lib/api";
import { useAuth } from "../lib/auth";

type Snapshot = {
  id: string;
  type: string;
  entityName: string;
  periodStart: string;
  periodEnd: string;
  data: Record<string, unknown>;
  createdAt: string;
};

export function ReportsPage() {
  const { canWrite } = useAuth();
  const [items, setItems] = useState<Snapshot[]>([]);
  const [selected, setSelected] = useState<Snapshot | null>(null);

  useEffect(() => {
    void api.get<Snapshot[]>("/reports").then((r) => setItems(r.data));
  }, []);

  async function generate() {
    const end = new Date();
    const start = new Date(end);
    start.setMonth(start.getMonth() - 1);
    await api.post("/reports/generate", {
      entityName: "Consolidated",
      periodStart: start.toISOString(),
      periodEnd: end.toISOString(),
    });
    const r = await api.get<Snapshot[]>("/reports");
    setItems(r.data);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-white">Reports</h1>
          <p className="mt-1 text-sm text-zinc-500">P&amp;L, balance sheet, and cash flow snapshots with audit trail.</p>
        </div>
        {canWrite && (
          <button
            type="button"
            onClick={() => void generate()}
            className="rounded-lg bg-[var(--color-accent)] px-4 py-2 text-sm font-semibold text-white"
          >
            Generate last month
          </button>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-[var(--color-border)] bg-white dark:bg-zinc-900/40">
          <div className="border-b border-[var(--color-border)] px-4 py-3 text-sm font-semibold">Snapshots</div>
          <ul className="max-h-[480px] divide-y divide-[var(--color-border)] overflow-auto">
            {items.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => setSelected(s)}
                  className="flex w-full flex-col items-start px-4 py-3 text-left text-sm hover:bg-zinc-50 dark:hover:bg-zinc-800/50"
                >
                  <span className="font-medium text-zinc-900 dark:text-white">{s.type.replaceAll("_", " ")}</span>
                  <span className="text-xs text-zinc-500">
                    {s.entityName} · {s.periodStart.slice(0, 10)} → {s.periodEnd.slice(0, 10)}
                  </span>
                </button>
              </li>
            ))}
            {!items.length && (
              <li className="px-4 py-8 text-center text-sm text-zinc-500">No reports — generate one.</li>
            )}
          </ul>
        </div>
        <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-2)] p-4">
          <div className="text-sm font-semibold text-zinc-900 dark:text-white">Drill-down</div>
          {selected ? (
            <pre className="mt-3 max-h-[440px] overflow-auto rounded-lg bg-white p-3 text-xs dark:bg-zinc-950 dark:text-zinc-300">
              {JSON.stringify(selected.data, null, 2)}
            </pre>
          ) : (
            <p className="mt-3 text-sm text-zinc-500">Select a snapshot to inspect JSON payload.</p>
          )}
        </div>
      </div>
    </div>
  );
}
