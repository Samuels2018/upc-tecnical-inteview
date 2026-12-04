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
docker-compose.yml     PostgreSQL + API + web (+ optional Adminer)
.github/workflows/     CI (lint, tests, Docker image builds)
Makefile               Shortcuts for Docker Compose and development tasks
SCALABILITY.md         Future scaling recommendations
ia/                    AI usage documentation
```

Work was delivered in small verified phases (tooling → data model → CSV load → auth/CRUD →
tests → frontend → delivery) so each step was linted, type-checked, tested and reviewed before
the next one.

## Requirements

- Node.js 20 LTS or 22 LTS (the project also runs on newer versions).
- npm 10+.
- Docker Engine + Compose v2 (or Docker Desktop).
- Free ports: `3000` (API), `3001` (frontend), `5432` (PostgreSQL), `8080` (Adminer, optional).

## Environment setup (required)

Real `.env` files are **not** committed. Create them once from the versioned templates:

```bash
# From the repository root
cp .env.example .env
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env
```

| File you create | Used by                        | Template                |
| --------------- | ------------------------------ | ----------------------- |
| `.env`          | Docker Compose / shared values | `.env.example`          |
| `apps/api/.env` | NestJS API (`DATABASE_URL`, …) | `apps/api/.env.example` |
| `apps/web/.env` | Next.js (`NEXT_PUBLIC_*`)      | `apps/web/.env.example` |

Compose has built-in defaults so `make up` can work without them, but local `make dev`
and `npm run build -w @upc/web` need the files above. Values are validated with Zod at
startup. The demo JWT secret is public by design (`X-Jwt-Secret`).

## Quick start (local development)

```bash
# 0. Create .env files (see Environment setup)
cp .env.example .env
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env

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

## Quick start (full stack in Docker)

```bash
# Optional but recommended: create env files first
cp .env.example .env
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env

# Build images and start db + api + web (healthchecks block until ready)
make up

# Optional: follow logs / stop
make up-logs
make down
```

| Service            | URL                                                                    |
| ------------------ | ---------------------------------------------------------------------- |
| Frontend           | http://localhost:3001                                                  |
| API                | http://localhost:3000                                                  |
| Health             | http://localhost:3000/health                                           |
| Adminer (optional) | http://localhost:8080 (`docker compose --profile tools up -d adminer`) |

Migrations run automatically on API startup (`DB_MIGRATIONS_RUN=true`). After the stack is
healthy, load the CSV once with `curl -X POST http://localhost:3000/load` (or `make load`
against the local database). Smoke-test key endpoints with `make smoke`.

## Demo users

| Username               | Password      | Role      |
| ---------------------- | ------------- | --------- |
| `admin@prueba.local`   | `Admin123!`   | `admin`   |
| `manager@prueba.local` | `Manager123!` | `manager` |

The users are created by the migration and re-ensured by the CSV load. Passwords are stored in
plain text because the brief explicitly asks for the password to be readable.

## Authentication (JWT)

```bash
# Login (public). Secret comes from the X-Jwt-Secret header; tokens do not expire.
curl -H 'X-Jwt-Secret: upc-catalogo-demo-secret-2026' \
  'http://localhost:3000/auth/login?username=admin@prueba.local&password=Admin123!'
# → { "accessToken": "<HS256 JWT>" }

# Reads: Authorization Bearer
curl -H "Authorization: Bearer $TOKEN" -H 'X-Jwt-Secret: ...' http://localhost:3000/products

# Mutations: token in the JSON body (admin only; manager gets 403)
curl -X POST -H 'Content-Type: application/json' -H 'X-Jwt-Secret: ...' \
  -d '{"token":"'$TOKEN'","upcCode":"...","upcDescription":"...","categoryCode":"...",
       "subCategoryCode":"...","dateAdded":"...","updatedDate":"...",
       "addedBy":"...","modifiedBy":"..."}' \
  http://localhost:3000/products
```

| Route                                                          | Roles          | Notes                |
| -------------------------------------------------------------- | -------------- | -------------------- |
| `GET /auth/login`                                              | public         | HS256, no expiration |
| `POST /load`                                                   | public         | bootstrap catalog    |
| `GET /products`, `GET /products/:id`                           | admin, manager | Bearer token         |
| `POST/PUT/PATCH/DELETE /products…`, `GET /products/:id/delete` | admin          | token in body        |
| `GET /categories`, `GET /categories/:code/subcategories`       | admin, manager | read-only            |

Errors follow the shared `apiError` shape (`statusCode`, `message`, `details`, `timestamp`, `path`).
Unique UPC returns **409**; category/subcategory inconsistency returns **400**; Zod failures return
**400** with a `details` array of issues.

## Initial load and normalization

The official file is `data/productos.csv` (120 data rows). It can be loaded in two ways:

```bash
# CLI, idempotent, safe to run multiple times
make load

# HTTP endpoint (public by design, used to bootstrap the catalog)
curl -X POST http://localhost:3000/load
```

Both return a summary:

```json
{
  "categories": { "created": 5, "existing": 0 },
  "subCategories": { "created": 18, "existing": 0 },
  "products": { "processed": 120, "created": 117, "updated": 0, "unchanged": 0 },
  "users": { "created": 0, "updated": 0 },
  "warnings": [
    {
      "row": 11,
      "code": "DUPLICATE_UPC",
      "message": "UPC 731135748917 already appeared in row 10; the last row wins."
    }
  ]
}
```

The official file produces 15 warnings; they are returned in the response and logged as a count.

Normalization rules (implemented in `apps/api/src/imports/csv-normalizer.ts` and covered by tests):

- Unquoted commas in `UpcDescription` are merged back into the description.
- Scientific notation (`4.24E+11`), letter look-alikes (`O` → `0`) and spaces are normalized.
- UPCs shorter than 12 digits are left-padded; longer or non-numeric values fail the load.
- `DD/MM/YYYY HH:mm` dates are converted to UTC ISO 8601. An impossible day such as
  `2026-02-30` is clamped to the last valid day of the month and reported as a warning.
- Lowercase category/subcategory codes are uppercased.
- A missing category is inferred from the subcategory prefix (`LIM-PAP` → `LIM`).
- A category that contradicts the subcategory prefix is corrected (`BEB` + `LAC-LEC` → `LAC`).
- A missing subcategory becomes `${Category}-GEN` (for example `SNK-GEN`).
- A missing description becomes `Product without description (<UPC>)`.
- Duplicate UPCs keep the last row and report a `DUPLICATE_UPC` warning. Three duplicates remain
  after normalization, so 120 rows produce 117 unique products.

The load is idempotent: the second run reports `created: 0`, `updated: 0` and `unchanged: 117`.
`users.created` is `0` on a migrated database because the migration already seeded the demo users.

## Data model

```
categories(code PK)
sub_categories(code PK, category_code FK → categories.code)
products(id PK, upc_code BIGINT UNIQUE, category_code FK, sub_category_code + category_code
         composite FK → sub_categories(code, category_code))
users(id PK, username UNIQUE, password, role CHECK IN ('admin', 'manager'))
```

`products.upc_code` is `BIGINT` to satisfy the numeric-storage requirement; the API will expose it
as a 12-character string so leading zeros are preserved. `date_added` and `updated_date` are
`timestamptz`. The composite foreign key guarantees at database level that a product's
subcategory belongs to its category.

## Verification

```bash
npm run verify            # Biome + typecheck + unit tests + build
npm run test:e2e          # disposable PostgreSQL database, migrations + HTTP + persistence
make db-up                # PostgreSQL 16
npm run db:migrate -w @upc/api
npm run db:check -w @upc/api   # schema:log must be empty
make load                 # run twice to confirm idempotency
make up && make smoke     # full Docker stack + endpoint smoke checks
```

The e2e suite recreates the `productos_upc_test` database on every run and never touches the
development database. CI (`.github/workflows/ci.yml`) runs the same verification on every push
and pull request against `main`/`master`, then builds both Docker images.

See `SCALABILITY.md` for how this single-node setup should evolve as user load grows.

## Environment files

**No `.env` is stored in git** (only templates). After cloning, create them:

```bash
cp .env.example .env
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env
```

| File you create | Purpose                                     |
| --------------- | ------------------------------------------- |
| `.env`          | Docker Compose and shared reference values  |
| `apps/api/.env` | API port, `DATABASE_URL`, `CSV_PATH`, flags |
| `apps/web/.env` | Public frontend `NEXT_PUBLIC_*`             |

Templates (`.env.example`) are versioned so the demo values are documented. API and
frontend configs are validated with Zod at startup. The demo `JWT_SECRET` is public by
design because the brief requires the frontend to send it in `X-Jwt-Secret`.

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
| `make up` / `make down`       | Build and start/stop the full Docker stack                 |
| `make smoke`                  | Hit key backend and frontend endpoints                     |

## Documentation language

All code comments and project documentation are written in English, following the project's
standard language.
