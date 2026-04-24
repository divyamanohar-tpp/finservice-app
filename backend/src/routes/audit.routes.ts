import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { requireAuth, requireRole } from "../middleware/auth.js";

export const auditRouter = Router();
auditRouter.use(requireAuth);

auditRouter.get("/", requireRole("ADMIN", "ANALYST"), async (req, res) => {
  const tenantId = req.auth!.tenantId;
  const logs = await prisma.auditLog.findMany({
    where: { tenantId },
    orderBy: { createdAt: "desc" },
    take: 200,
    include: { user: { select: { id: true, email: true, name: true } } },
  });
  res.json(logs);
});
