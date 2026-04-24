import type { Prisma } from "@prisma/client";
import { prisma } from "./prisma.js";

export async function writeAudit(params: {
  tenantId: string;
  userId?: string | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  metadata?: Prisma.InputJsonValue;
}) {
  await prisma.auditLog.create({
    data: {
      tenantId: params.tenantId,
      userId: params.userId ?? undefined,
      action: params.action,
      resourceType: params.resourceType,
      resourceId: params.resourceId ?? undefined,
      metadata: params.metadata ?? undefined,
    },
  });
}
