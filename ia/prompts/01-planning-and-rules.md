# Prompt 01 — Planning and rules

## Prompt

> Act as a senior full-stack architect. Before touching code:
> 1. Read the provided files (PDF, CSV, compose file, `.env.example`, README).
> 2. Propose a minimal but solid architecture for NestJS + Next.js + PostgreSQL.
> 3. Split the work into verifiable phases aligned with HU-01..HU-04 and the extras.
> 4. Define the tooling stack: Biome, Husky, Zod for environment, strict TypeScript.
> 5. Identify CSV risks and how to mitigate them without losing rows.
> 6. Do not move to the next phase without real verification (lint, typecheck, tests, build,
>    endpoints).

## Agent response (summary)

The following decisions were made:

- npm workspaces monorepo: `apps/api`, `apps/web`, `packages/contracts`.
- NestJS 11 + TypeORM + PostgreSQL 16 (from the provided compose file).
- Next.js 16 (App Router) + React 19 + Tailwind 4.
- Shared Zod contracts to avoid duplicated validation.
- Explicit migrations (no `synchronize`) so the model is reproducible.
- CSV importer with a pure, testable normalization stage.
- Custom authentication guard that reads the secret from `X-Jwt-Secret` on every request.
- Global exception filter that attaches technical `details`.
- Phases 0..8, each with a verification criterion.

## Rejection criteria

`synchronize: true` was rejected (not reproducible and can destroy data), a fixed API
`JWT_SECRET` was rejected (the brief requires the secret sent by the frontend), and storing UPC as
`VARCHAR` was rejected (the brief requires a numeric column).
