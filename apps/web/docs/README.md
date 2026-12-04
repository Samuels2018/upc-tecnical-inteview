# Frontend — how to run

Next.js app on port **3001**, calling the API on **3000**.

## Prerequisites

- Node.js 20/22 + npm
- API reachable at `NEXT_PUBLIC_API_URL` (default `http://localhost:3000`)
- Shared secret `NEXT_PUBLIC_JWT_SECRET` must match what you send as `X-Jwt-Secret`

## Environment setup (required for local web)

```bash
# From repository root — create local env from template (not committed)
cp apps/web/.env.example apps/web/.env
```

| File you create | Purpose                                         |
| --------------- | ----------------------------------------------- |
| `apps/web/.env` | `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_JWT_SECRET` |

Template: `apps/web/.env.example`. Validated by Zod in `src/lib/env.ts` — the app fails
fast with a clear message if misconfigured.

**Build/CI:** `NEXT_PUBLIC_*` are inlined at `next build`. CI sets the public demo values
in `.github/workflows/ci.yml`. Docker builds pass them as build args (see compose).
Without `apps/web/.env`, export the same variables before `npm run build -w @upc/web`.

## Option A — Docker (full stack)

From repository root (starts db + api + web):

```bash
cp apps/web/.env.example apps/web/.env   # optional for compose (defaults exist)
make up
# open http://localhost:3001
make down   # stop
```

Frontend waits until the API healthcheck is green.

## Option B — Local development

```bash
# Repository root
cp .env.example .env
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env

npm install
make db-up
make migrate
make load          # optional but needed to see products
make dev           # runs contracts + API + Next together
```

Or only the frontend (API already running):

```bash
npm run dev -w @upc/web
# http://localhost:3001
```

## Option C — Production build locally

```bash
cp apps/web/.env.example apps/web/.env
npm run build -w @upc/web
npm run start -w @upc/web   # next start --port 3001
```

## Environment reference

| Variable                 | Required | Example                         |
| ------------------------ | -------- | ------------------------------- |
| `NEXT_PUBLIC_API_URL`    | yes      | `http://localhost:3000`         |
| `NEXT_PUBLIC_JWT_SECRET` | yes      | `upc-catalogo-demo-secret-2026` |

## First run checklist

0. Create `apps/web/.env` from `apps/web/.env.example` (see above).
1. API `GET /health` → `status: "ok"`.
2. Open http://localhost:3001/login.
3. Sign in:

   | User                   | Password      |
   | ---------------------- | ------------- |
   | `admin@prueba.local`   | `Admin123!`   |
   | `manager@prueba.local` | `Manager123!` |

4. Catalog loads (run `POST /load` on the API if the table is empty).
5. Admin: create/edit/delete products. Manager: read-only.

## Session

- Token key: `localStorage["upc_access_token"]`.
- Survives refresh (brief requirement).
- Logout clears the key and returns to `/login`.
- Invalid/expired secret or token → 401 → session cleared.

## Tests

```bash
npm run test -w @upc/web     # Vitest
npm run typecheck -w @upc/web
```

## Troubleshooting

| Symptom                 | Fix                                                             |
| ----------------------- | --------------------------------------------------------------- |
| Blank login / env error | Create `apps/web/.env` from `.env.example`                      |
| 401 on every call       | Secret mismatch: web `NEXT_PUBLIC_JWT_SECRET` vs `X-Jwt-Secret` |
| CORS errors             | API `CORS_ORIGIN` should be `*` or the web origin               |
| Empty list              | Load CSV: `curl -X POST http://localhost:3000/load`             |
| Port 3001 busy          | `npm run dev -w @upc/web -- --port 3002` or free the port       |
