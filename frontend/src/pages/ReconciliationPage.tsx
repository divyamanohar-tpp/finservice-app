import { useCallback, useEffect, useState } from "react";
import api from "../lib/api";
import { useAuth } from "../lib/auth";
import { DataTable, type Column } from "../components/DataTable";

type MatchGroup = {
  id: string;
  confidence: number;
  method: string;
  status: string;
  lines: { transaction: { id: string; description: string; amount: number; source: string } }[];
};

type Tx = {
  id: string;
  description: string;
  amount: number;
  source: string;
  status: string;
};

export function ReconciliationPage() {
  const { canWrite } = useAuth();
  const [groups, setGroups] = useState<MatchGroup[]>([]);
  const [exceptions, setExceptions] = useState<Tx[]>([]);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [g, e] = await Promise.all([
      api.get<MatchGroup[]>("/matching/suggestions"),
      api.get<Tx[]>("/matching/exceptions"),
    ]);
    setGroups(g.data);
    setExceptions(e.data);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function scan() {
    setMsg(null);
    const { data } = await api.post<{ async: boolean }>("/matching/scan");
    setMsg(data.async ? "Scan queued (Redis). Results appear shortly." : "Scan completed inline.");
    await load();
  }

  async function confirm(id: string) {
    await api.post(`/matching/${id}/confirm`);
    await load();
  }

  async function reject(id: string) {
    await api.post(`/matching/${id}/reject`);
    await load();
  }

  const matchCols: Column<MatchGroup>[] = [
    {
      key: "lines",
      header: "Lines",
      render: (g) => (
        <ul className="space-y-1 text-xs">
          {g.lines.map((l) => (
            <li key={l.transaction.id}>
              <span className="font-mono text-zinc-500">{l.transaction.source}</span>{" "}
              {l.transaction.description.slice(0, 48)}
              … <span className="font-mono">${l.transaction.amount}</span>
            </li>
          ))}
        </ul>
      ),
    },
    {
      key: "conf",
      header: "Confidence",
      className: "text-right",
      render: (g) => `${(g.confidence * 100).toFixed(0)}%`,
    },
    { key: "method", header: "Method", render: (g) => g.method },
    { key: "status", header: "Status", render: (g) => g.status },
    {
      key: "act",
      header: "",
      render: (g) =>
        canWrite && g.status === "SUGGESTED" ? (
          <div className="flex justify-end gap-2">
            <button
              type="button"
              className="rounded-md bg-emerald-600 px-2 py-1 text-xs font-medium text-white"
              onClick={() => void confirm(g.id)}
            >
              Confirm
            </button>
            <button
              type="button"
              className="rounded-md border border-zinc-300 px-2 py-1 text-xs dark:border-zinc-600"
              onClick={() => void reject(g.id)}
            >
              Reject
            </button>
          </div>
        ) : null,
    },
  ];

  const exCols: Column<Tx>[] = [
    { key: "d", header: "Description", render: (r) => r.description },
    { key: "a", header: "Amount", className: "font-mono text-right text-xs", render: (r) => `$${r.amount}` },
    { key: "s", header: "Source", render: (r) => r.source },
    { key: "st", header: "Status", render: (r) => r.status },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-white">Reconciliation</h1>
          <p className="mt-1 text-sm text-zinc-500">Rule + AI suggestions, confirm or send back to open.</p>
        </div>
        {canWrite && (
          <button
            type="button"
            onClick={() => void scan()}
            className="rounded-lg bg-[var(--color-accent)] px-4 py-2 text-sm font-semibold text-white"
          >
            Run match scan
          </button>
        )}
      </div>
      {msg && <p className="text-sm text-zinc-600 dark:text-zinc-400">{msg}</p>}

      <section>
        <h2 className="mb-3 text-sm font-semibold text-zinc-900 dark:text-white">Match groups</h2>
        <DataTable columns={matchCols} rows={groups} empty="No match groups yet — run a scan." />
      </section>

      <section>
        <h2 className="mb-3 text-sm font-semibold text-zinc-900 dark:text-white">Exception queue</h2>
        <DataTable columns={exCols} rows={exceptions} empty="No exceptions." />
      </section>
    </div>
  );
}
