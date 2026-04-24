import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { signToken } from "../middleware/auth.js";
import { writeAudit } from "../lib/audit.js";

export const authRouter = Router();

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(4),
});

authRouter.post("/login", async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const user = await prisma.user.findFirst({
    where: { email: parsed.data.email },
    include: { tenant: true },
  });
  if (!user || !(await bcrypt.compare(parsed.data.password, user.passwordHash))) {
    return res.status(401).json({ error: "Invalid credentials" });
  }

  const token = signToken({ sub: user.id, tenantId: user.tenantId, role: user.role });
  await writeAudit({
    tenantId: user.tenantId,
    userId: user.id,
    action: "LOGIN",
    resourceType: "User",
    resourceId: user.id,
  });

  return res.json({
    token,
    user: { id: user.id, email: user.email, name: user.name, role: user.role, tenantId: user.tenantId },
    tenant: { id: user.tenant.id, name: user.tenant.name },
  });
});
