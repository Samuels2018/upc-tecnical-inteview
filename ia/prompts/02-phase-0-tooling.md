# Prompt 02 — Phase 0: scaffolding and tooling

## Prompt

> Create the repository foundation:
> - npm workspaces with `apps/api` (NestJS), `apps/web` (Next.js) and `packages/contracts`.
> - Biome as the only linter/formatter; remove generated ESLint/Prettier.
> - Husky with `pre-commit` (lint-staged) and `pre-push` (`npm run verify`).
> - Zod environment validation for API and frontend.
> - Shared Zod contracts.
> - Versioned `.env` files so the evaluator does not need extra setup.
> - `ia/` folder and a phases file at the root.
> - Verify with lint, typecheck, tests and build.

## Decisions made during execution

- The NestJS 12 CLI does not support Node 23; the client was scaffolded with CLI 11 and NestJS 11
  was kept, which is stable and satisfies the mandatory stack.
- TypeScript was pinned to 5.9 because `ts-jest` does not support TypeScript 7 yet.
- Vitest was configured with `passWithNoTests` so `npm run test` works before frontend tests are
  written in phases 6 and 7.
- Demo `.env` files are versioned with explicit `.gitignore` exceptions; real secrets would not be
  committed.

## Verification performed

- `npm run verify` → OK (Biome, typecheck, 5 environment tests, build of all three packages).
- `npx lint-staged` → OK on 37 files.
- Real API start (`node dist/main.js`) and `curl http://localhost:3000/` → OK.
- During startup, Biome had converted `AppService` to `import type`, breaking dependency injection.
  `useImportType` was disabled and the API was verified again. This finding is why the workflow
  includes running the app, not only building it.
