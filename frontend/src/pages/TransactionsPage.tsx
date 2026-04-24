import { useCallback, useEffect, useState } from "react";
import api from "../lib/api";
import { useAuth } from "../lib/auth";
import { DataTable, type Column } from "../components/DataTable";

type Tx = {
  id: string;
  postedAt: string;
  amount: number;
  currency: string;
  description: string;
  counterparty: string | null;
  source: string;
  status: string;
  category: string | null;
  anomalyScore: number | null;
};

export function TransactionsPage() {
  const { canWrite } = useAuth();
  const [rows, setRows] = useState<Tx[]>([]);
  const [status, setStatus] = useState<string>("");
  const [search, setSearch] = useState("");
  const [nl, setNl] = useState("");

  const load = useCallback(async () => {
    const { data } = await api.get<{ items: Tx[] }>("/transactions", {
      params: { status: status || undefined, search: search || undefined, take: 100 },
    });
    setRows(data.items);
  }, [status, search]);

  useEffect(() => {
    void load();
  }, [load]);

  async function runNl() {
    if (!nl.trim()) return;
    const { data } = await api.post<{ items: Tx[] }>("/transactions/nl-query", { query: nl });
    setRows(data.items);
  }

  const columns: Column<Tx>[] = [
    { key: "date", header: "Date", render: (r) => r.postedAt.slice(0, 10) },
    { key: "desc", header: "Description", render: (r) => r.description },
    { key: "party", header: "Counterparty", render: (r) => r.counterparty ?? "—" },
    {
      key: "amt",
      header: "Amount",
      className: "text-right font-mono text-xs",
      render: (r) => `${r.amount.toLocaleString()} ${r.currency}`,
    },
    { key: "src", header: "Source", render: (r) => r.source },
    { key: "st", header: "Status", render: (r) => r.status },
    {
      key: "anom",
      header: "Risk",
      render: (r) =>
        r.anomalyScore != null ? (
          <span className={r.anomalyScore > 0.5 ? "text-amber-600" : ""}>{r.anomalyScore.toFixed(2)}</span>
        ) : (
          "—"
        ),
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-white">Transactions</h1>
        <p className="mt-1 text-sm text-zinc-500">Unified ledger across bank, ERP, and uploads.</p>
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-2)] p-4 lg:flex-row lg:items-end">
        <div className="flex-1">
          <label className="text-xs font-medium text-zinc-500">Search</label>
          <input
            className="mt-1 w-full rounded-lg border border-[var(--color-border)] bg-white px-3 py-2 text-sm dark:bg-zinc-950"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Description, counterparty, ref…"
          />
        </div>
        <div>
          <label className="text-xs font-medium text-zinc-500">Status</label>
          <select
            className="mt-1 w-full rounded-lg border border-[var(--color-border)] bg-white px-3 py-2 text-sm dark:bg-zinc-950 lg:w-40"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="">All</option>
            <option value="OPEN">Open</option>
            <option value="MATCHED">Matched</option>
            <option value="EXCEPTION">Exception</option>
            <option value="REVIEW">Review</option>
          </select>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white dark:bg-white dark:text-zinc-900"
        >
          Apply
        </button>
      </div>

      {canWrite && (
        <div className="rounded-xl border border-[var(--color-border)] bg-white p-4 dark:bg-zinc-900/40">
          <div className="text-xs font-semibold uppercase tracking-wide text-[var(--color-accent)]">
            Natural language → filters
          </div>
          <div className="mt-2 flex gap-2">
            <input
              className="flex-1 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm dark:bg-zinc-950"
              placeholder='e.g. "unmatched transactions over 10000"'
              value={nl}
              onChange={(e) => setNl(e.target.value)}
            />
            <button
              type="button"
              onClick={() => void runNl()}
              className="rounded-lg bg-[var(--color-accent)] px-4 py-2 text-sm font-medium text-white"
            >
              Run
            </button>
          </div>
        </div>
      )}

      <DataTable columns={columns} rows={rows} empty="No transactions match filters." />
    </div>
  );
}
