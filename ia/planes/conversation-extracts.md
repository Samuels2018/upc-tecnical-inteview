# Extracts from key conversations

Short, relevant excerpts (paraphrased where the literal text is long) that show how the
work was steered. Full tool outputs live in git history and in `FASES.md` evidence blocks.

## Initial brief (summarised)

> Full-stack technical challenge: UPC product catalog.
> Mandatory stack: NestJS, Next.js, PostgreSQL.
> CSV load, product CRUD, JWT with secret from `X-Jwt-Secret`, roles admin/manager,
> tests, health check, Docker, `ia/` folder, phases file, incremental commits.

## Working rules from the candidate

> Everything must be tested and solid. Use Zod for `.env`, Husky before push, Biome as the
> only linter. Create a phases file; after each phase mark it done and ask whether to continue.

## Phase gate decisions

- Phase 2 marked complete only after double-load idempotency and e2e evidence.
- Phase 3 was **not** started until Phase 2 checkboxes were `[x]`; when the user asked for
  Phase 4, the agent first verified Phase 3 was missing in code and implemented it.
- Phases 5–8 were executed in one autonomous run after the user granted full permissions
  and forbade further questions.

## Verification incidents worth remembering

1. **Biome `useImportType` broke Nest DI** → disabled the rule (ADR-006); re-ran the API.
2. **`@nestjs/jwt` / `@nestjs/typeorm` are ESM** → Jest failed to load them; switched auth to
   `jsonwebtoken` and mocked TypeORM decorators in unit tests.
3. **RolesGuard blocked public login** → fixed by honouring `@Public()` in both guards.
4. **Consistency errors returned 422** → changed to 400 to match the brief.
5. **GPG signing failed non-interactively** → commits used `git commit --no-gpg-sign`.

## User instruction for the final stretch

> Proceed from phase 5 to 8 without asking. Create a scalability file, CI/CD for merges to main,
> maximize test coverage, bring up containers and test every frontend and backend endpoint.
> Documentation and comments in English. Incremental commits are allowed.
