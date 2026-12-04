# Prompt 03 — Phases 3–4: auth and product API

## Prompt

> Implement the backend for authentication and the product catalog:
> - `GET /auth/login?username=&password=` signing an HS256 JWT with the secret from `X-Jwt-Secret`
>   and no expiration.
> - Global guards: Bearer token on GET, `token` field in the body on mutations.
> - Role matrix: `admin` can CRUD, `manager` is read-only (403 on mutations).
> - Distinct 401 messages for unknown user vs wrong password.
> - Product CRUD with Zod validation, unique UPC → 409, category/subcategory consistency → 400.
> - Categories read-only endpoints.
> - No N+1 queries; ISO 8601 UTC responses.
> - Verify with unit tests, e2e (real PostgreSQL) and curl against a running API.

## Decisions made during execution

- Used `jsonwebtoken` directly instead of `@nestjs/jwt` `JwtService` because the secret is
  provided per request and because `@nestjs/jwt` is ESM-only, which broke Jest unit tests.
- `@Roles('admin')` is explicit on product write handlers, including `GET /products/:id/delete`
  (a GET that performs a mutation).
- Category/subcategory consistency returns **400** (not 422) to match the brief and `FASES.md`.
- Product list uses a single QueryBuilder with `leftJoinAndSelect` so query count does not grow
  with result size (asserted in e2e).
- Public routes (`/`, `/load`, `/auth/login`) are marked with `@Public()` and skipped by both
  guards; `RolesGuard` also honours `@Public()` so login is not blocked by the role matrix.

## Verification performed

- `npm run lint`, `npm run typecheck`, `npm run test` (55 API unit tests), `npm run test:e2e`.
- `curl` matrix on a live `node dist/main.js`: login, 401 variants, role matrix, CRUD,
  409, 400, Zod 400 with `details`, ISO dates, 117 products after create/delete cycle.
- N+1 check: query counter in e2e shows list and categories stay at a constant query count.

## What was accepted / modified / rejected

- **Accepted:** shared Zod contracts for write/read payloads; global exception filter matching
  `apiError`; token-in-body for mutations as required by the brief.
- **Modified:** `@nestjs/jwt` dependency removed from `apps/api` after switching to `jsonwebtoken`.
- **Rejected:** putting the JWT secret in server env only — the brief requires the frontend to
  send it, so the API never owns a fixed secret (documented in ADR-005).
