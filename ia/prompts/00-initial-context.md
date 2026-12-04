# Prompt 00 — Initial context

## User input (summary of the literal request)

> Full-stack technical challenge: UPC product catalog.
> Mandatory stack: NestJS (API), Next.js (frontend) and PostgreSQL.
> Deliver a public repository, incremental commit history and an `ia/` folder.
>
> Candidate working rules (as originally stated, then expanded into the full operating
> protocol below):
> 1. Everything must be tested and solid.
> 2. Use Zod to validate `.env` data.
> 3. Use Husky to validate everything before pushing.
> 4. Use Biome as the linter/formatter (simpler and more convenient).
> 5. Create a phases file and, after each phase, ask whether to continue with the next
>    one, crossing out completed phases.

## Expanded working protocol (defined and supervised before/during delivery)

The five bullets above were not treated as a checklist to skim. They were turned into a
**written operating protocol**: every rule below was defined up front, applied while the
code was written, and **supervised** at phase gates (human review of evidence + automated
verification) before the next phase was allowed to start.

### A. Quality bar (rule 1 — “tested and solid”, made concrete)

| Control           | How it was supervised                                                                  |
| ----------------- | -------------------------------------------------------------------------------------- |
| Lint / format     | Biome on every commit via `lint-staged`; full `npm run lint` at each phase gate        |
| Types             | Strict TypeScript; `npm run typecheck` required green before calling a phase done      |
| Unit tests        | Jest (API) + Vitest (web); business rules, auth, guards, CSV normalization, forms      |
| Integration / e2e | Real disposable PostgreSQL; load idempotency, role matrix, CRUD, N+1 query counts      |
| Runtime proof     | API started and hit with `curl`/Supertest — not “it builds so it works”                |
| Full gate         | `npm run verify` (lint → typecheck → tests → build) wired into Husky `pre-push` and CI |

Nothing was marked complete on visual inspection alone. A phase only advanced when its
**evidence block** (commands run + observed results) existed and had been reviewed.

### B. Configuration and contracts (rules 2–4 — made binding)

- **Zod at every boundary:** environment variables (API + frontend), shared product/auth
  contracts in `@upc/contracts`, and request bodies/query strings via a validation pipe.
  Invalid config fails fast at startup with a readable message.
- **Husky + lint-staged:** pre-commit formats/stages only intended files; pre-push runs the
  full verify pipeline so broken code cannot leave the machine quietly.
- **Biome as the single linter/formatter:** ESLint/Prettier from scaffolds were removed;
  generated rules that broke NestJS DI (`useImportType`) were disabled **after** a failed
  runtime test, not before — the fix itself was supervised by re-running the app.
- **Language:** all code comments and documentation in English (project convention).

### C. Phased delivery under supervision (rule 5 — made operational)

Work was split into small phases (tooling → data model → CSV load → auth/CRUD → tests →
frontend → delivery). For **each** phase the same supervision loop applied:

1. **Plan** the phase against the brief (HU mapping in `ia/planes/general-plan.md`).
2. **Implement** with the constraints above (no N+1, UTC ISO dates, Zod at boundaries…).
3. **Verify** with real commands (lint, typecheck, tests, e2e, endpoint smoke).
4. **Record** decisions/ADRs and what was accepted, modified or rejected (`ia/`).
5. **Gate:** do not start the next phase until the previous one’s evidence is solid.

Later, the user granted autonomous execution for phases 5–8; the **same verification and
documentation loop** still applied — only the “ask before continuing” step was waived.

### D. Delivery hygiene (supervised at the end)

- Incremental **Conventional Commits**, one logical change per commit, grouped on
  **phase-named branches** merged into `main`.
- **No sensitive or heavy artifacts in git:** assignment PDF, all local `.env` files and
  build outputs stripped from history; only versioned `.env.example` templates remain
  (create real `.env` files locally — see root README).
- Public repo layout: `apps/`, `packages/`, `ia/`, `docs` runbooks, CI on `main`, root
  `SCALABILITY.md`.

### E. What “supervised” meant in practice

- Every architectural choice is a short ADR in `ia/planes/technical-decisions.md`
  (context → decision → consequence), including conscious trade-offs (plain-text passwords
  because the brief demands readable passwords).
- Failures found by running the code (Biome DI break, ESM/Jest, RolesGuard vs public
  login, 422→400) were **fixed and documented**, not papered over.
- Prompts, plans and conversation extracts are kept under `ia/` so a reviewer can see
  _what was asked, what was decided, and what was thrown away_.

## Key functional context extracted from the PDF

- Initial load from `data/productos.csv` (official source, every row).
- Product CRUD; categories and subcategories are read-only.
- JWT HS256 authentication using the secret sent by the frontend in `X-Jwt-Secret`.
- Non-expiring token stored in `localStorage`.
- GET: token in `Authorization: Bearer`. Mutations: token in the body (`token` field).
- Roles: `admin` (CRUD) and `manager` (GET only).
- UPC unique, 12 digits, stored as a numeric value.
- A product's subcategory must belong to its category.
- Errors must include the full technical message.
- Extras: Jest tests, `/health` and dependent Category → Subcategory selection.

## Agent observations before writing code

The CSV was inspected and several real anomalies were found that the brief does not mention but
that affect the load:

- 120 data rows.
- Duplicate UPCs (`731135748917`, `778100434956`).
- One row has an unquoted comma in `UpcDescription` (row 118 splits into 10 columns).
- UPC values with spaces, 11 digits, scientific notation (`4.24E+11`) and a letter `O` instead of
  `0`.
- Non-ISO dates (`15/03/2026 10:00`).
- Lowercase category/subcategory codes.
- Empty `CategoryCode` in one row and empty `SubCategoryCode` in another.
- Category inconsistent with the subcategory (`BEB` + `LAC-LEC`).

These observations become normalization rules and tests, not "ignored data". They were
reviewed against the load summary (120 → 117 unique products, 15 warnings) before the
import phase was considered complete.
