# Technical decisions (short ADRs)

## ADR-001 — npm workspaces monorepo

**Context:** API and frontend share contracts and validation utilities.
**Decision:** workspaces with `apps/*` and `packages/*`; contracts live in `@upc/contracts`.
**Consequence:** one `npm install`, root scripts and no duplicated contracts. The contracts package
is compiled to `dist` so NestJS and Next.js can consume it without special configuration.

## ADR-002 — TypeORM with explicit migrations

**Context:** the brief requires a reproducible model and relationships with integrity.
**Decision:** TypeORM 0.3 with explicit SQL migrations and `synchronize: false`.
**Consequence:** full control over foreign keys, composite keys and indexes. The schema is
auditable.

## ADR-003 — UPC as BIGINT

**Context:** the brief asks for a numeric UPC to save space and speed up lookups.
**Decision:** `BIGINT UNIQUE` in PostgreSQL; the API receives and returns 12-digit strings.
**Consequence:** leading zeros are preserved when exposing the value and JSON precision issues are
avoided.

## ADR-004 — Readable passwords

**Context:** the brief requires support to read a user's password from the database.
**Decision:** passwords are stored in plain text as requested.
**Consequence:** this is a conscious security anti-pattern; production would use Argon2id and a
reset flow. It is documented in the README.

## ADR-005 — JWT with per-request secret

**Context:** the frontend chooses the secret used to sign/verify the token (`X-Jwt-Secret`).
**Decision:** the API does not use a fixed secret; a guard reads the header and verifies the token
with it. Login signs with the same header. `jsonwebtoken` is called directly (HS256, no `expiresIn`)
instead of `@nestjs/jwt`'s module-level `JwtService`, because the secret changes on every request.
**Consequence:** the requirement is met, although this is not the usual server-side JWT model. The
limitation is documented. Using `jsonwebtoken` keeps unit tests free of ESM-only Nest packages.

## ADR-006 — `useImportType` disabled in Biome

**Context:** Biome converted `import { AppService }` into `import type { AppService }` in a NestJS
controller. At compile time the import was elided and `emitDecoratorMetadata` produced
`design:paramtypes: [Function]`, so Nest could not resolve the dependency at runtime
(`UnknownDependenciesException`).
**Decision:** disable `style.useImportType` and use value imports for every provider involved in
dependency injection.
**Consequence:** this was detected by starting the API, not only by building it. It is documented
so it is not repeated. It is an example of why verification includes running the app.

## ADR-007 — CSV normalization in its own layer

**Context:** the CSV has anomalies that would lose rows or break the load if left untreated.
**Decision:** a pure normalizer (no database access) that fixes values and reports warnings; the
importer only persists already validated data.
**Consequence:** every rule can be tested without Postgres and the load is idempotent by `upcCode`.

## ADR-008 — Import conflict policy

**Context:** the official CSV is not perfectly clean: it has duplicate UPCs, an unquoted comma, an
impossible date, lowercase codes, blank fields and UPC formatting errors.
**Decision:** repair what can be repaired deterministically and report a warning for every repair;
resolve duplicate UPCs with "last row wins"; clamp an impossible calendar day to the last day of
the month; reject values that cannot be repaired safely (for example a non-numeric UPC).
**Consequence:** all 120 rows are processed and accounted for, while the products table remains
unique by UPC. The response exposes the warnings so the data-quality issues are visible instead of
silent. The e2e suite proves that a second load is a no-op.

## ADR-009 — Health endpoint and container healthchecks

**Context:** HU-E2 requires a health check for the API and PostgreSQL, and operators need a single
URL that fails when either dependency is down.
**Decision:** `GET /health` (public) reports `api` and `database` (`SELECT 1`); Docker Compose and
the Dockerfiles use that URL (or `pg_isready` for the database service) as HEALTHCHECK.
**Consequence:** `docker compose up --wait` blocks until the stack is actually usable, and the
frontend can surface the same payload on `/health`.

## ADR-010 — Multi-stage Docker images

**Context:** production containers must not ship compilers, test runners or the monorepo source
tree.
**Decision:** multi-stage builds (`node:22-bookworm-slim`) — build contracts + app, then copy only
`dist`/`.next` and production `node_modules` into the runtime stage.
**Consequence:** smaller images, fewer attack-surface packages, slightly longer CI builds (cached
by GitHub Actions).

## ADR-011 — CI on pull requests and pushes to main

**Context:** merges to `main` must be gated by real verification, not by local confidence.
**Decision:** GitHub Actions workflow runs lint, typecheck, unit tests, e2e against a Postgres
service container, full build, then builds both Docker images (no push in the challenge repo).
**Consequence:** every PR gets the same evidence as a local `npm run verify` plus e2e.

## ADR-012 — Frontend session without a state library

**Context:** the catalog needs login, role-aware UI and a token in `localStorage`.
**Decision:** React context (`SessionProvider`) + a single API client module; no Redux/Zustand.
**Consequence:** fewer dependencies and a clear 401 path (`handleUnauthorized`), which is enough
for two roles and a handful of pages.
