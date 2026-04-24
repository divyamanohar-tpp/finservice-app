import { useState } from "react";
import api from "../lib/api";
import { useAuth } from "../lib/auth";

type Msg = { role: "user" | "assistant"; content: string };

export function CopilotPage() {
  const { canWrite } = useAuth();
  const [input, setInput] = useState("Why is our match rate below 100%?");
  const [messages, setMessages] = useState<Msg[]>([]);
  const [loading, setLoading] = useState(false);

  async function send() {
    if (!input.trim()) return;
    const next: Msg[] = [...messages, { role: "user", content: input }];
    setMessages(next);
    setInput("");
    setLoading(true);
    try {
      const { data } = await api.post<{ text: string; provider: string }>("/copilot/chat", {
        messages: next.map((m) => ({ role: m.role, content: m.content })),
      });
      setMessages([...next, { role: "assistant", content: data.text }]);
    } catch {
      setMessages([
        ...next,
        { role: "assistant", content: "Request failed. Is the API running and are you authenticated?" },
      ]);
    } finally {
      setLoading(false);
    }
  }

  async function draftRule() {
    const intent = prompt("Describe the rule in plain language:");
    if (!intent) return;
    await api.post("/copilot/generate-rule", { intent });
    alert("Draft rule created (disabled) — open Workflows to enable after review.");
  }

  async function draftReport() {
    await api.post("/copilot/generate-report", { period: "month" });
    alert("Reports generated — see Reports tab.");
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-white">AI Copilot</h1>
        <p className="mt-1 text-sm text-zinc-500">
          Ask operational questions, draft reconciliation rules, or spin financial statements.
        </p>
      </div>

      {canWrite && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void draftRule()}
            className="rounded-lg border border-[var(--color-border)] bg-white px-3 py-1.5 text-xs font-medium dark:bg-zinc-900"
          >
            Draft rule from intent
          </button>
          <button
            type="button"
            onClick={() => void draftReport()}
            className="rounded-lg border border-[var(--color-border)] bg-white px-3 py-1.5 text-xs font-medium dark:bg-zinc-900"
          >
            Generate monthly reports
          </button>
        </div>
      )}

      <div className="min-h-[320px] space-y-3 rounded-xl border border-[var(--color-border)] bg-white p-4 dark:bg-zinc-900/40">
        {messages.length === 0 && (
          <p className="text-sm text-zinc-500">Start a conversation. Set <code>OPENAI_API_KEY</code> for full LLM mode.</p>
        )}
        {messages.map((m, i) => (
          <div
            key={i}
            className={`rounded-lg px-3 py-2 text-sm ${m.role === "user" ? "ml-8 bg-[var(--color-surface-2)]" : "mr-8 bg-zinc-50 dark:bg-zinc-800/80"}`}
          >
            <div className="text-xs font-semibold uppercase text-zinc-400">{m.role}</div>
            <div className="prose prose-sm mt-1 max-w-none whitespace-pre-wrap dark:prose-invert">{m.content}</div>
          </div>
        ))}
        {loading && <p className="text-xs text-zinc-500">Thinking…</p>}
      </div>

      <div className="flex gap-2">
        <textarea
          className="min-h-[88px] flex-1 resize-y rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm dark:bg-zinc-950"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about revenue, exceptions, or DSO…"
        />
        <button
          type="button"
          onClick={() => void send()}
          disabled={loading}
          className="self-end rounded-xl bg-[var(--color-accent)] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
        >
          Send
        </button>
      </div>
    </div>
  );
}
