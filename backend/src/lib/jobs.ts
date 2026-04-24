import { Queue, Worker } from "bullmq";
import { getRedis } from "./redis.js";
import { prisma } from "./prisma.js";
import { simulateReminder } from "../services/ar.service.js";
import { runRuleSuggestions, persistMatchGroup, aiBoostConfidence, flagAnomalies } from "../services/matching.service.js";
import { MatchStatus } from "@prisma/client";

const connection = getRedis();

export const queues = {
  finance: connection
    ? new Queue("finance", { connection })
    : null,
};

export function startWorkers() {
  if (!connection) {
    console.warn("[jobs] Redis unavailable — background jobs disabled");
    return;
  }

  new Worker(
    "finance",
    async (job) => {
      if (job.name === "ar-reminder") {
        const { tenantId, invoiceId } = job.data as { tenantId: string; invoiceId: string };
        await simulateReminder(tenantId, invoiceId);
      }
      if (job.name === "reconciliation-scan") {
        const { tenantId } = job.data as { tenantId: string };
        await flagAnomalies(tenantId);
        const suggestions = await runRuleSuggestions(tenantId);
        for (const s of suggestions) {
          const txs = await prisma.transaction.findMany({ where: { id: { in: s.transactionIds } } });
          const conf = aiBoostConfidence(
            txs.map((t) => ({ id: t.id, description: t.description })),
            s.confidence
          );
          await persistMatchGroup(tenantId, { ...s, confidence: conf }, MatchStatus.SUGGESTED);
        }
      }
    },
    { connection }
  );

  console.log("[jobs] BullMQ worker started");
}

export async function enqueueReminder(tenantId: string, invoiceId: string) {
  if (!queues.finance) return { queued: false };
  await queues.finance.add("ar-reminder", { tenantId, invoiceId }, { removeOnComplete: true });
  return { queued: true };
}

export async function enqueueReconciliationScan(tenantId: string) {
  if (!queues.finance) return { queued: false };
  await queues.finance.add("reconciliation-scan", { tenantId }, { removeOnComplete: true });
  return { queued: true };
}
