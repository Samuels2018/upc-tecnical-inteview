# AI usage — UPC Catalog

This folder documents how AI was used during the technical challenge, as required by the brief.
The goal is not to dump prompts, but to show the reasoning: what was planned, generated, accepted,
modified or rejected.

## Tool used

- **OpenCode** (agentic CLI) with the **`opencode/mimo-v2.6-flash`** model (earlier sessions used
  `opencode/big-pickle`).
- Main uses: planning, monorepo scaffolding, implementation of auth/CRUD/frontend, test generation,
  Docker/CI setup and documentation. Every architectural decision was reviewed against the brief
  and against the real behavior of the stack (no code was accepted without running it).

## Methodology

1. Read the PDF, CSV, `docker-compose.yml` and `.env.example` before writing any code.
2. Detect real data issues (duplicates, malformed rows, non-ISO dates, invalid UPCs, empty
   categories) and turn them into explicit normalization rules.
3. Work in small phases with mandatory verification (lint, typecheck, tests, build and manual
   endpoint checks) to keep the project solid; phase evidence lives in commit messages and
   `ia/` plans rather than a root checklist file.
4. Document prompts and decisions for each phase in `ia/`.

## Contents

| File                                 | Purpose                                      |
| ------------------------------------ | -------------------------------------------- |
| `prompts/00-initial-context.md`      | Context and working rules given to the agent |
| `prompts/01-planning-and-rules.md`   | Planning prompt and acceptance criteria      |
| `prompts/02-phase-0-tooling.md`      | Phase 0 scaffolding and tooling prompt       |
| `prompts/03-phases-3-4-auth-crud.md` | Auth + product API implementation prompt     |
| `prompts/04-phases-5-8-delivery.md`  | Tests, frontend, Docker, CI and docs prompt  |
| `plans/general-plan.md`              | Phase plan and mapping to user stories       |
| `plans/technical-decisions.md`       | Short ADRs and assumptions                   |
| `plans/conversation-extracts.md`     | Key conversation extracts and incidents      |

## What was accepted, modified or rejected

- **Accepted:** npm workspaces monorepo, Biome, Husky, Zod for environment and shared contracts.
  This removes duplication and lets both API and frontend validate the same contract.
- **Modified:** the NestJS/Next.js generated scaffolding was cleaned up (ESLint and Prettier were
  removed) so Biome is the only tool. Experimental Next.js options were disabled because they did
  not add value and could introduce unexpected behavior.
- **Fixed after a runtime test:** Biome converted a provider import to `import type`, which broke
  NestJS dependency injection (`design:paramtypes: [Function]`). `useImportType` was disabled and
  the API was started again to confirm the fix. See ADR-006.
- **Fixed after unit tests:** `@nestjs/jwt` and `@nestjs/typeorm` ship as ESM and Jest (CJS) could
  not load them. Auth switched to direct `jsonwebtoken`; unit tests mock TypeORM decorators.
- **Rejected:** Prisma as the ORM. It is a good option, but TypeORM was preferred for its direct
  NestJS integration, explicit migrations and full SQL control (needed for composite keys and
  indexes). Storing UPC as text was also rejected: the brief requires a numeric field, so it is
  stored as `BIGINT` and exposed as a 12-digit string to preserve leading zeros.
- **Rejected:** hashing passwords. The brief explicitly requires support to read a user's password
  from the database. This is documented as a conscious trade-off; a real system would use
  Argon2/bcrypt and a reset flow.
- **Rejected:** extra frontend state libraries and SSR data fetching for the catalog; session
  context plus component state is enough for this product size (YAGNI).
- **Language convention:** all code comments and documentation are written in English, as required
  by the candidate's working rules.

## Note on secrets

The frontend `JWT_SECRET` is public by design (`NEXT_PUBLIC_JWT_SECRET`) because the brief requires
the frontend to choose the secret used to sign and verify the token. In a real system this would
not be a secret. See also `SCALABILITY.md` for how auth should evolve when leaving challenge
constraints.
