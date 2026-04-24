import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import api from "../lib/api";

type Kpis = {
  dso: number;
  matchRate: number;
  openAr: number;
  overdueInvoices: number;
  openExceptions: number;
  closeCycleHours: number;
  pendingTasks: number;
};

export function DashboardPage() {
  const [kpis, setKpis] = useState<Kpis | null>(null);
  const [series, setSeries] = useState<{ month: string; revenue: number; expenses: number }[]>([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [k, s] = await Promise.all([api.get<Kpis>("/dashboard/kpis"), api.get("/dashboard/series")]);
      if (!cancelled) {
        setKpis(k.data);
        setSeries(s.data);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const cards = kpis
    ? [
        { label: "DSO (proxy)", value: `${kpis.dso}d`, hint: "Days sales outstanding" },
        { label: "Match rate", value: `${(kpis.matchRate * 100).toFixed(1)}%`, hint: "Matched transactions" },
        { label: "Open AR", value: `$${kpis.openAr.toLocaleString()}`, hint: "Outstanding invoices" },
        { label: "Exceptions", value: String(kpis.openExceptions), hint: "Needs review" },
        { label: "Close cycle (est.)", value: `${kpis.closeCycleHours}h`, hint: "Tasks + unmatched load" },
        { label: "Pending tasks", value: String(kpis.pendingTasks), hint: "Workflow queue" },
      ]
    : [];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-white">Dashboard</h1>
        <p className="mt-1 text-sm text-zinc-500">
          Real-time finance KPIs — DSO, reconciliation health, and close readiness.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((c) => (
          <div
            key={c.label}
            className="rounded-xl border border-[var(--color-border)] bg-white p-4 dark:bg-zinc-900/40"
          >
            <div className="text-xs font-medium uppercase tracking-wide text-zinc-500">{c.label}</div>
            <div className="mt-2 text-2xl font-semibold tabular-nums text-zinc-900 dark:text-white">{c.value}</div>
            <div className="mt-1 text-xs text-zinc-400">{c.hint}</div>
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-[var(--color-border)] bg-white p-4 dark:bg-zinc-900/40">
        <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">Revenue vs expenses</h2>
        <div className="mt-4 h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={series}>
              <CartesianGrid strokeDasharray="3 3" className="stroke-zinc-200 dark:stroke-zinc-700" />
              <XAxis dataKey="month" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="revenue" fill="oklch(0.55 0.18 250)" radius={[4, 4, 0, 0]} name="Revenue" />
              <Bar dataKey="expenses" fill="oklch(0.65 0.12 30)" radius={[4, 4, 0, 0]} name="Expenses" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
