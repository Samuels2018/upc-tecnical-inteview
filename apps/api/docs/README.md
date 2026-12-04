# API — how to run

Mandatory stack: **Node.js + NestJS + PostgreSQL** (Docker for the database).

Ports: **3000** (API), **5432** (PostgreSQL), **8080** (Adminer, optional).

## Prerequisites

- Node.js 20 LTS or 22 LTS, npm 10+
- Docker Engine + Compose v2 (for PostgreSQL)
- Free ports as above

## Option A — Docker (full stack, recommended for evaluation)

From the **repository root**:

```bash
# Build and start db + api + web (healthchecks must pass)
make up
# or: docker compose up -d --build

# Load the official CSV once (public endpoint)
curl -X POST http://localhost:3000/load

# Smoke-test key endpoints
make smoke

# Stop (keeps the database volume)
make down
```

| Service | URL                          |
| ------- | ---------------------------- |
| API     | http://localhost:3000        |
| Health  | http://localhost:3000/health |
| Web     | http://localhost:3001        |

Migrations run automatically on API startup (`DB_MIGRATIONS_RUN=true`).

## Option B — Local development (without building API/web images)

```bash
# From repository root
npm install                 # builds @upc/contracts via postinstall
make db-up                  # PostgreSQL only, waits until healthy
make migrate                # apply schema
make load                   # idempotent CSV load (safe to re-run)
make dev                    # contracts watch + API + Next.js
```

- API: http://localhost:3000
- Web: http://localhost:3001

Stop the database later with `make db-down`.

## Option C — Makefile only (subset of commands)

```bash
make help          # list all targets
make db-up         # start PostgreSQL
make migrate       # run migrations
make load          # CSV load
make test          # unit tests (workspace)
make test-e2e      # e2e against disposable DB
make verify        # lint + typecheck + tests + build
make up / make down
make smoke
```

## Environment

Demo files are versioned so the evaluator needs zero setup:

| File            | Purpose                                     |
| --------------- | ------------------------------------------- |
| `.env`          | Compose + shared defaults                   |
| `apps/api/.env` | API port, `DATABASE_URL`, `CSV_PATH`, flags |
| `.env.example`  | Template without surprises                  |

Required variables (validated with Zod at startup):

- `DATABASE_URL` — must start with `postgres://` or `postgresql://`
- `API_PORT`, `CORS_ORIGIN`, `DB_MIGRATIONS_RUN`, `DB_LOGGING`, `DB_POOL_SIZE`, `CSV_PATH`

JWT secret is **not** stored server-side for verification: clients send `X-Jwt-Secret`
on every request (brief requirement).

## Demo credentials

| Username               | Password      | Role    |
| ---------------------- | ------------- | ------- |
| `admin@prueba.local`   | `Admin123!`   | admin   |
| `manager@prueba.local` | `Manager123!` | manager |

```bash
curl -H 'X-Jwt-Secret: upc-catalogo-demo-secret-2026' \
  'http://localhost:3000/auth/login?username=admin@prueba.local&password=Admin123!'
```

## Tests

```bash
npm run test          # Jest unit tests (API)
npm run test:e2e      # needs PostgreSQL (make db-up)
npm run verify        # full gate used by pre-push and CI
```

## Troubleshooting

| Symptom             | Fix                                                            |
| ------------------- | -------------------------------------------------------------- |
| `ECONNREFUSED 5432` | `make db-up` and wait for `(healthy)`                          |
| Schema drift        | `npm run db:check -w @upc/api` must say “up to date”           |
| Empty catalog       | `curl -X POST http://localhost:3000/load`                      |
| 401 on products     | Send `X-Jwt-Secret` + Bearer (GET) or body `token` (mutations) |
| Port already in use | Free 3000/3001/5432 or change `API_PORT` / compose ports       |
