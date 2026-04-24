import { useEffect, useState } from "react";
import api from "../lib/api";
import { useAuth } from "../lib/auth";
import { DataTable, type Column } from "../components/DataTable";

type Invoice = {
  id: string;
  number: string;
  customerName: string;
  dueDate: string;
  amount: number;
  paidAmount: number;
  currency: string;
  status: string;
  riskScore: number | null;
};

type Aging = {
  buckets: { current: number; d30: number; d60: number; d90: number; d90p: number };
  dso: number;
};

export function ARPage() {
  const { canWrite } = useAuth();
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [aging, setAging] = useState<Aging | null>(null);

  useEffect(() => {
    (async () => {
      const [i, a] = await Promise.all([api.get<Invoice[]>("/ar/invoices"), api.get<Aging>("/ar/aging")]);
      setInvoices(i.data);
      setAging(a.data);
    })();
  }, []);

  async function remind(id: string) {
    await api.post(`/ar/invoices/${id}/remind`);
    alert("Reminder queued or simulated — check audit log.");
  }

  async function risk(id: string) {
    const { data } = await api.post<{ risk: number }>(`/ar/invoices/${id}/risk`);
    setInvoices((prev) => prev.map((x) => (x.id === id ? { ...x, riskScore: data.risk } : x)));
  }

  const cols: Column<Invoice>[] = [
    { key: "n", header: "Invoice", render: (r) => r.number },
    { key: "c", header: "Customer", render: (r) => r.customerName },
    { key: "due", header: "Due", render: (r) => r.dueDate.slice(0, 10) },
    {
      key: "bal",
      header: "Open balance",
      className: "font-mono text-right text-xs",
      render: (r) => `${(r.amount - r.paidAmount).toLocaleString()} ${r.currency}`,
    },
    { key: "st", header: "Status", render: (r) => r.status },
    {
      key: "risk",
      header: "Risk",
      render: (r) => (r.riskScore != null ? (r.riskScore * 100).toFixed(0) + "%" : "—"),
    },
    {
      key: "act",
      header: "",
      render: (r) =>
        canWrite ? (
          <div className="flex justify-end gap-2">
            <button
              type="button"
              className="text-xs font-medium text-[var(--color-accent)]"
              onClick={() => void risk(r.id)}
            >
              Score
            </button>
            <button
              type="button"
              className="text-xs font-medium text-zinc-600 dark:text-zinc-400"
              onClick={() => void remind(r.id)}
            >
              Remind
            </button>
          </div>
        ) : null,
    },
  ];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-white">
          Accounts receivable
        </h1>
        <p className="mt-1 text-sm text-zinc-500">Aging, risk, and simulated collections touchpoints.</p>
      </div>

      {aging && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          {(
            [
              ["Current", aging.buckets.current],
              ["1–30", aging.buckets.d30],
              ["31–60", aging.buckets.d60],
              ["61–90", aging.buckets.d90],
              ["90+", aging.buckets.d90p],
              ["DSO", aging.dso],
            ] as const
          ).map(([label, val]) => (
            <div
              key={label}
              className="rounded-xl border border-[var(--color-border)] bg-white p-3 dark:bg-zinc-900/40"
            >
              <div className="text-xs font-medium text-zinc-500">{label}</div>
              <div className="mt-1 text-lg font-semibold tabular-nums text-zinc-900 dark:text-white">
                {label === "DSO" ? `${val}d` : `$${Number(val).toLocaleString()}`}
              </div>
            </div>
          ))}
        </div>
      )}

      <DataTable columns={cols} rows={invoices} />
    </div>
  );
}
