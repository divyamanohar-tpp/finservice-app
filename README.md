# Autonomous Finance Platform

Full-stack MVP for finance operations: multi-source ingestion, reconciliation (rules + AI-assisted heuristics), accounts receivable, financial reporting, workflow automation, and an AI copilot. Built for demo and extension—**not** production-hardened.

## Stack

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS 4, Recharts, React Router 7  
- **Backend:** Node.js, Express 5, Prisma 6, PostgreSQL, BullMQ + Redis (optional fallback when Redis is down)  
- **Auth:** JWT with roles `ADMIN`, `ANALYST`, `VIEWER`  
- **AI:** OpenAI when `OPENAI_API_KEY` is set; otherwise heuristic + NL filter fallbacks  

## Quick start

1. **Infrastructure**

   ```bash
   docker compose up -d
   ```

   Postgres is exposed on **55432**, Redis on **46379** (avoids common local port clashes).

2. **Backend**

   ```bash
   cd backend
   cp .env.example .env
   npm install
   npx prisma db push
   npm run db:seed
   npm run dev
   ```

   API: `http://localhost:4000` (health: `GET /health`).

3. **Frontend**

   ```bash
   cd frontend
   npm install
   npm run dev
   ```

   Open `http://localhost:5173`. Vite proxies `/api` to the backend.

### Demo users (after seed)

| Email               | Password   | Role    |
|---------------------|------------|---------|
| admin@demo.local    | demo1234   | ADMIN   |
| analyst@demo.local  | demo1234   | ANALYST |
| viewer@demo.local   | demo1234   | VIEWER  |

Disable background jobs: set `DISABLE_REDIS=true` in `backend/.env` (matching still runs inline on `POST /api/matching/scan`).

## API surface (contract summary)

Base path: `/api`. All routes except `POST /auth/login` require `Authorization: Bearer <jwt>`.

| Method | Path | Roles | Description |
|--------|------|-------|-------------|
| POST | `/auth/login` | — | `{ email, password }` → token + user |
| GET | `/transactions` | all | Query: `status`, `source`, `minAmount`, `maxAmount`, `search`, `take`, `skip` |
| POST | `/transactions/nl-query` | ADMIN, ANALYST | `{ query }` → heuristic or LLM-derived filters + rows |
| PATCH | `/transactions/:id/classify` | ADMIN, ANALYST | `{ category }` |
| GET | `/matching/suggestions` | all | Match groups with lines |
| POST | `/matching/scan` | ADMIN, ANALYST | Rule + AI-boost scan (queue if Redis up) |
| POST | `/matching/suggestions` | ADMIN, ANALYST | Manual group `{ transactionIds[], method? }` |
| POST | `/matching/:id/confirm` \| `/reject` | ADMIN, ANALYST | Confirm / reject group |
| GET | `/matching/exceptions` | all | Exception-style transactions |
| GET | `/ar/invoices` | all | Invoices + payments |
| GET | `/ar/aging` | all | Buckets + DSO proxy |
| POST | `/ar/invoices/:id/remind` | ADMIN, ANALYST | Simulated / queued reminder |
| POST | `/ar/invoices/:id/risk` | ADMIN, ANALYST | Recompute delay risk score |
| POST | `/ar/payments` | ADMIN, ANALYST | Record payment (optional `invoiceId`) |
| GET | `/reports` | all | Optional `?type=PROFIT_LOSS` etc. |
| POST | `/reports/generate` | ADMIN, ANALYST | `{ periodStart, periodEnd, entityName? }` → P&amp;L, BS, CF |
| GET | `/reports/:id` | all | Snapshot JSON |
| GET/POST/PATCH | `/workflows/rules` | GET all; mutate ADMIN, ANALYST | Rule builder payload |
| GET/POST | `/workflows/tasks` | GET all; create ADMIN, ANALYST | |
| POST | `/workflows/tasks/:id/transition` | ADMIN, ANALYST | `{ status }` enum |
| POST | `/workflows/evaluate` | ADMIN, ANALYST | Evaluate `UNMATCHED_LARGE` rules |
| GET | `/dashboard/kpis` \| `/dashboard/series` | all | KPIs + chart series |
| GET/POST | `/ingestion/sources` | GET all; POST ADMIN, ANALYST | |
| POST | `/ingestion/upload` | ADMIN, ANALYST | `multipart/form-data` field `file` (.csv / .xlsx) |
| GET | `/ingestion/jobs` | all | |
| POST | `/copilot/chat` | all | `{ messages[] }` |
| POST | `/copilot/generate-rule` | ADMIN, ANALYST | `{ intent }` → draft disabled rule |
| POST | `/copilot/generate-report` | ADMIN, ANALYST | `{ period: "month" \| "quarter" }` |
| GET | `/erp/mock/ledger` | all | Mock payload |
| POST | `/erp/mock/sync` | ADMIN, ANALYST | Import mock ERP lines |
| GET | `/audit` | ADMIN, ANALYST | Recent audit entries |

## Optional Python ML service

The repo does not include a Python worker; the API is structured so you can add a sidecar later for payment-delay models or heavier embeddings without changing the core contract.

## Project layout

```
backend/          Express API, Prisma schema, BullMQ workers, services
frontend/         Vite React SPA
docker-compose.yml
```

## License

Private / demo use—add your own license if you ship this further.
