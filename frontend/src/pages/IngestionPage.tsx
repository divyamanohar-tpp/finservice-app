import { useEffect, useState } from "react";
import api from "../lib/api";
import { useAuth } from "../lib/auth";
import { DataTable, type Column } from "../components/DataTable";
import { Database, Upload } from "lucide-react";

type Source = { id: string; name: string; type: string; lastSyncAt: string | null };
type Job = { id: string; status: string; recordsProcessed: number; createdAt: string; error: string | null };

export function IngestionPage() {
  const { canWrite } = useAuth();
  const [sources, setSources] = useState<Source[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [file, setFile] = useState<File | null>(null);

  async function refresh() {
    const [s, j] = await Promise.all([api.get<Source[]>("/ingestion/sources"), api.get<Job[]>("/ingestion/jobs")]);
    setSources(s.data);
    setJobs(j.data);
  }

  useEffect(() => {
    void refresh();
  }, []);

  async function upload() {
    if (!file) return;
    const fd = new FormData();
    fd.append("file", file);
    await api.post("/ingestion/upload", fd, { headers: { "Content-Type": "multipart/form-data" } });
    setFile(null);
    await refresh();
    alert("Import complete.");
  }

  async function erpSync() {
    await api.post("/erp/mock/sync");
    await refresh();
    alert("Mock ERP sync complete.");
  }

  const srcCols: Column<Source>[] = [
    { key: "n", header: "Name", render: (r) => r.name },
    { key: "t", header: "Type", render: (r) => r.type },
    { key: "l", header: "Last sync", render: (r) => (r.lastSyncAt ? r.lastSyncAt.slice(0, 19) : "—") },
  ];

  const jobCols: Column<Job>[] = [
    { key: "c", header: "Created", render: (r) => r.createdAt.slice(0, 19) },
    { key: "s", header: "Status", render: (r) => r.status },
    { key: "n", header: "Records", render: (r) => String(r.recordsProcessed) },
    { key: "e", header: "Error", render: (r) => r.error ?? "—" },
  ];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-white">Data ingestion</h1>
        <p className="mt-1 text-sm text-zinc-500">CSV / Excel uploads and mock ERP connectors normalize into one schema.</p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-[var(--color-border)] bg-white p-4 dark:bg-zinc-900/40">
          <div className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-white">
            <Upload className="size-4" />
            File upload
          </div>
          {canWrite ? (
            <div className="mt-4 space-y-3">
              <input type="file" accept=".csv,.xlsx,.xls" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
              <button
                type="button"
                disabled={!file}
                onClick={() => void upload()}
                className="rounded-lg bg-[var(--color-accent)] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
              >
                Import
              </button>
            </div>
          ) : (
            <p className="mt-3 text-sm text-zinc-500">View only — sign in as analyst to upload.</p>
          )}
        </div>
        <div className="rounded-xl border border-[var(--color-border)] bg-white p-4 dark:bg-zinc-900/40">
          <div className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-white">
            <Database className="size-4" />
            Mock ERP
          </div>
          <p className="mt-2 text-sm text-zinc-500">Pulls deterministic sample ledger lines into transactions.</p>
          {canWrite && (
            <button
              type="button"
              onClick={() => void erpSync()}
              className="mt-4 rounded-lg border border-[var(--color-border)] px-4 py-2 text-sm font-medium"
            >
              Sync now
            </button>
          )}
        </div>
      </div>

      <section>
        <h2 className="mb-3 text-sm font-semibold text-zinc-900 dark:text-white">Sources</h2>
        <DataTable columns={srcCols} rows={sources} empty="No sources — ERP sync creates one." />
      </section>
      <section>
        <h2 className="mb-3 text-sm font-semibold text-zinc-900 dark:text-white">Ingestion jobs</h2>
        <DataTable columns={jobCols} rows={jobs} />
      </section>
    </div>
  );
}
