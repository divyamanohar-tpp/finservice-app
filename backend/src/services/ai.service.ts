import OpenAI from "openai";
import { prisma } from "../lib/prisma.js";

const openaiKey = process.env.OPENAI_API_KEY;

function getClient() {
  if (!openaiKey) return null;
  return new OpenAI({ apiKey: openaiKey });
}

export async function copilotChat(messages: { role: "user" | "assistant" | "system"; content: string }[]) {
  const client = getClient();
  if (client) {
    try {
      const res = await client.chat.completions.create({
        model: "gpt-4o-mini",
        messages: [
          {
            role: "system",
            content:
              "You are an expert finance operations copilot for reconciliation, AR, and reporting. Be concise, cite metrics when inferable, and suggest next actions.",
          },
          ...messages,
        ],
        temperature: 0.3,
      });
      const text = res.choices[0]?.message?.content ?? "";
      return { text, provider: "openai" as const };
    } catch (e) {
      console.warn("[copilot] OpenAI error, falling back:", e);
    }
  }

  const last = messages.filter((m) => m.role === "user").pop()?.content ?? "";
  const lower = last.toLowerCase();
  let text =
    "I'm running in **demo mode** without `OPENAI_API_KEY`. Here is a heuristic response:\n\n";

  if (lower.includes("unmatched") || lower.includes("match")) {
    const count = await prisma.transaction.count({
      where: { status: { in: ["OPEN", "EXCEPTION", "REVIEW"] } },
    });
    text += `There are **${count}** transactions in non-matched states across the demo tenant. Filter Reconciliation → Exceptions for manual review.`;
  } else if (lower.includes("revenue")) {
    text +=
      "Revenue variance is often driven by **timing** (invoice cut-off) or **credits**. Compare P&L this month vs last in Reports and drill into category `revenue` in Transactions.";
  } else {
    text +=
      "Try asking: *Show unmatched transactions over $10k*, *Explain DSO trend*, or *Draft a reconciliation rule for ACH fees*.";
  }

  return { text, provider: "heuristic" as const };
}

export async function nlToFilters(query: string): Promise<Record<string, unknown>> {
  const client = getClient();
  if (client) {
    const res = await client.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        {
          role: "system",
          content: `Convert the user question into a compact JSON filter for transactions API:
{ "minAmount": number?, "maxAmount": number?, "status": "OPEN"|"MATCHED"|"EXCEPTION"|"REVIEW"?, "source": "BANK"|"LEDGER"|"ERP"|"CSV"|"API"? }
Only output valid JSON, no markdown.`,
        },
        { role: "user", content: query },
      ],
      temperature: 0,
    });
    const raw = res.choices[0]?.message?.content ?? "{}";
    try {
      return JSON.parse(raw.replace(/```json\n?|\n?```/g, "").trim());
    } catch {
      return {};
    }
  }

  const f: Record<string, unknown> = {};
  const q = query.toLowerCase();
  const m = q.match(/>\s*\$?([\d,]+)/);
  if (m) f.minAmount = Number(m[1].replace(/,/g, ""));
  if (q.includes("unmatched") || q.includes("open")) f.status = "OPEN";
  if (q.includes("exception")) f.status = "EXCEPTION";
  if (q.includes("bank")) f.source = "BANK";
  return f;
}
