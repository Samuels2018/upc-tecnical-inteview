# UPC Product Catalog

Full-stack application to manage a product catalog identified by UPC codes: initial CSV load,
product CRUD, JWT authentication and role-based access.

**Mandatory stack:** NestJS (API) + Next.js (frontend) + PostgreSQL.

## Repository layout

```
apps/
  api/                 NestJS API (TypeORM + PostgreSQL)
  web/                 Next.js frontend
packages/
  contracts/           Shared Zod schemas and types
data/productos.csv     Official source data
docker-compose.yml     PostgreSQL 16 (+ optional Adminer)
Makefile               Shortcuts for Docker Compose and development tasks
FASES.md               Phase tracking
ia/                    AI usage documentation
```

## Requirements

- Node.js 20 LTS or 22 LTS (the project also runs on newer versions).
- npm 10+.
- Docker Engine + Compose v2 (or Docker Desktop).
- Free ports: `3000` (API), `3001` (frontend), `5432` (PostgreSQL), `8080` (Adminer, optional).

## Quick start

```bash
# 1. Install dependencies (also builds the shared contracts package)
npm install

# 2. Start PostgreSQL
make db-up

# 3. Run migrations and the initial CSV load
make migrate
make load

# 4. Start API and frontend in development mode
make dev
```

API: http://localhost:3000 — Frontend: http://localhost:3001

## Environment files

Demo environment files are versioned so the evaluator can run the project without extra setup:

- `.env` — Docker Compose and shared reference values.
- `apps/api/.env` — API configuration.
- `apps/web/.env` — public frontend configuration.

All of them are validated with Zod at startup. The demo `JWT_SECRET` is public by design because the
brief requires the frontend to send it in `X-Jwt-Secret`.

## Scripts

| Command                       | Description                                                |
| ----------------------------- | ---------------------------------------------------------- |
| `npm run dev`                 | Start contracts watcher, API and frontend                  |
| `npm run build`               | Build contracts, API and frontend                          |
| `npm run lint`                | Run Biome checks                                           |
| `npm run lint:fix`            | Format and auto-fix with Biome                             |
| `npm run typecheck`           | Type-check all workspaces                                  |
| `npm run test`                | Run unit tests                                             |
| `npm run test:e2e`            | Run API end-to-end tests                                   |
| `npm run verify`              | Full pre-push verification (lint, typecheck, tests, build) |
| `make db-up` / `make db-down` | Start/stop PostgreSQL                                      |
| `make migrate`                | Run database migrations                                    |
| `make load`                   | Run the idempotent CSV load                                |

## Documentation language

All code comments and project documentation are written in English, following the project's
standard language.
