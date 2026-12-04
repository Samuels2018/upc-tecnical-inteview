# API architecture

NestJS application that exposes the UPC product catalog. Mandatory stack: **NestJS + PostgreSQL**.

## High-level diagram

```
                    ┌─────────────────────────────────────────┐
  Browser / curl    │                 NestJS API              │
  ───────────────►  │  main.ts (CORS, bootstrap)              │
  X-Jwt-Secret      │                                         │
  Bearer | body     │  APP_GUARD  AuthGuard → RolesGuard      │
                    │  APP_FILTER AllExceptionsFilter         │
                    │                                         │
                    │  Controllers                            │
                    │   /auth/login          AuthController   │
                    │   /products…           ProductsController
                    │   /categories…         CategoriesController
                    │   /load                LoadController   │
                    │   /health              HealthController │
                    │   /                    AppController    │
                    │                                         │
                    │  Services                               │
                    │   AuthService  (jsonwebtoken HS256)     │
                    │   ProductsService (rules + queries)     │
                    │   CategoriesService (read-only)         │
                    │   ImportService  (CSV → upsert)         │
                    │                                         │
                    │  TypeORM DataSource ──────────────────► │ PostgreSQL 16
                    │   migrations (synchronize: false)       │
                    └─────────────────────────────────────────┘
```

## Module layout

| Module             | Path              | Responsibility                                      |
| ------------------ | ----------------- | --------------------------------------------------- |
| `AuthModule`       | `src/auth/`       | Login, HS256 sign/verify, `AuthGuard`, `RolesGuard` |
| `ProductsModule`   | `src/products/`   | Product CRUD, UPC uniqueness, taxonomy consistency  |
| `CategoriesModule` | `src/categories/` | Read-only categories and subcategories              |
| `ImportsModule`    | `src/imports/`    | CSV parse, normalize, idempotent load               |
| `HealthModule`     | `src/health/`     | `GET /health` (API + `SELECT 1`)                    |
| `DatabaseModule`   | `src/database/`   | TypeORM root, env-driven options, migrations        |
| `common/`          | `src/common/`     | `@Public`, `@Roles`, Zod pipe, exception filter     |
| `config/`          | `src/config/`     | Zod-validated environment                           |

## Request pipeline

1. **CORS** — `CORS_ORIGIN` (default `*`), allows `Authorization` and `X-Jwt-Secret`.
2. **AuthGuard** (global) — skips `@Public()` routes; reads `X-Jwt-Secret`;
   - `GET`/`HEAD` → token from `Authorization: Bearer <jwt>`
   - mutations → token from JSON body field `token`
   - verifies HS256 with the per-request secret (no expiry).
3. **RolesGuard** (global) — skips public routes; default matrix:
   - reads → `admin` or `manager`
   - mutations → `admin` only (or explicit `@Roles('admin')`).
4. **ZodValidationPipe** — body/query validation from `@upc/contracts`; 400 + `details[]`.
5. **Controller → Service** — business rules in the service layer.
6. **AllExceptionsFilter** — maps every error to the shared `apiError` shape:
   `{ statusCode, message, error?, details?, timestamp, path }`.

## Data access rules

- UPC stored as `BIGINT UNIQUE`, exposed as a 12-digit string (leading zeros preserved).
- Product list and detail use joins (`leftJoinAndSelect` / relations) — **no N+1**.
- Composite FK `(sub_category_code, category_code)` enforces subcategory ∈ category at DB level.
- Migrations only (`synchronize: false`); applied on boot when `DB_MIGRATIONS_RUN=true`.

## Auth model (brief constraints)

- Secret is **not** fixed on the server: every request carries `X-Jwt-Secret`.
- Token payload: `{ sub, username, role }`, algorithm **HS256**, **no `exp`**.
- Passwords stored in plain text so support can read them (brief requirement / ADR-004).

## Error contract

| Status | Meaning                                       |
| ------ | --------------------------------------------- |
| 400    | Zod validation or taxonomy inconsistency      |
| 401    | Missing/invalid token, bad login credentials  |
| 403    | Manager attempting a mutation                 |
| 404    | Unknown product/category id                   |
| 409    | Duplicate `upcCode`                           |
| 422    | Unprocessable CSV row during `/load`          |
| 500    | Unexpected failure (stack logged server-side) |

## Testing layout

- Unit: `src/**/*.spec.ts` (Jest) — rules, auth, guards, pipes, CSV.
- e2e: `test/catalog.e2e.ts` — real disposable PostgreSQL, full HTTP matrix, N+1 query counts.
- Health: used as Docker `HEALTHCHECK` against `/health`.
