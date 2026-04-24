import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import { Decimal } from "@prisma/client/runtime/library";
import { authRouter } from "./routes/auth.routes.js";
import { transactionsRouter } from "./routes/transactions.routes.js";
import { matchingRouter } from "./routes/matching.routes.js";
import { arRouter } from "./routes/ar.routes.js";
import { reportsRouter } from "./routes/reports.routes.js";
import { workflowsRouter } from "./routes/workflows.routes.js";
import { dashboardRouter } from "./routes/dashboard.routes.js";
import { ingestionRouter } from "./routes/ingestion.routes.js";
import { copilotRouter } from "./routes/copilot.routes.js";
import { erpRouter } from "./routes/erp.routes.js";
import { auditRouter } from "./routes/audit.routes.js";
import { startWorkers } from "./lib/jobs.js";

const app = express();
app.use(helmet());
app.use(
  cors({
    origin: process.env.CORS_ORIGIN ?? "http://localhost:5173",
    credentials: true,
  })
);
app.use(morgan("dev"));
app.use(express.json({ limit: "2mb" }));

app.set("json replacer", (_key: string, value: unknown) => {
  if (value instanceof Decimal) return value.toNumber();
  return value;
});

app.get("/health", (_req, res) => res.json({ ok: true }));

app.use("/api/auth", authRouter);
app.use("/api/transactions", transactionsRouter);
app.use("/api/matching", matchingRouter);
app.use("/api/ar", arRouter);
app.use("/api/reports", reportsRouter);
app.use("/api/workflows", workflowsRouter);
app.use("/api/dashboard", dashboardRouter);
app.use("/api/ingestion", ingestionRouter);
app.use("/api/copilot", copilotRouter);
app.use("/api/erp", erpRouter);
app.use("/api/audit", auditRouter);

const port = Number(process.env.PORT ?? 4000);
app.use(
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  (err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error(err);
    res.status(500).json({ error: "Internal error" });
  }
);

startWorkers();

app.listen(port, () => {
  console.log(`API listening on http://localhost:${port}`);
});
