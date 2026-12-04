# General plan

## Architecture

```
.
├── apps/
│   ├── api/            # NestJS + TypeORM + PostgreSQL
│   │   ├── src/
│   │   │   ├── auth/           # login, guards, dynamic JWT
│   │   │   ├── categories/     # read-only queries
│   │   │   ├── products/       # CRUD and business rules
│   │   │   ├── imports/        # CSV + normalization + idempotent load
│   │   │   ├── health/         # GET /health (API + database)
│   │   │   ├── users/          # entity and seed
│   │   │   ├── database/       # data source and migrations
│   │   │   ├── common/         # filters, pipes, decorators
│   │   │   └── config/         # Zod-validated environment
│   │   ├── Dockerfile          # multi-stage production image
│   │   └── test/               # e2e with real PostgreSQL
│   └── web/            # Next.js App Router
│       ├── Dockerfile
│       └── src/
│           ├── app/            # login, catalog, detail, form, health
│           ├── components/     # header, protected, product form
│           ├── lib/            # env, api client, session
│           └── test/           # Vitest + Testing Library setup
├── packages/
│   └── contracts/      # shared Zod schemas
├── data/productos.csv
├── docker-compose.yml  # db + api + web (+ optional Adminer)
├── .github/workflows/  # CI on push/PR (lint, tests, images)
├── Makefile
├── SCALABILITY.md
└── ia/
```

## Phases

Work was split into the phases below **to guarantee project solidity**: each phase had to pass
verification (lint, typecheck, tests, build, endpoint checks) before the next one started.

| Phase | Goal                                          | User stories        |
| ----- | --------------------------------------------- | ------------------- |
| 0     | Monorepo, Biome, Husky, Zod, contracts, `ia/` | —                   |
| 1     | Data model and migrations                     | HU-01               |
| 2     | Idempotent CSV load and users                 | HU-01               |
| 3     | JWT login and roles                           | HU-03, HU-04        |
| 4     | Product CRUD and queries                      | HU-02, HU-04        |
| 5     | Backend tests                                 | HU-E1               |
| 6     | Frontend login and session                    | HU-03               |
| 7     | Frontend catalog, form and roles              | HU-02, HU-04, HU-E3 |
| 8     | `/health`, Docker, CI, README, delivery       | HU-E2               |

## Cross-cutting rules

- No N+1: relationships resolved with joins/eager loading and paginated lists where applicable.
- Dates always UTC ISO 8601.
- UPC: `BIGINT` in the database, 12-digit string in JSON.
- Validation at the boundary (Zod) and business rules in the domain/service layer.
- Errors include a technical message and `details`.
- Every change is verified by running commands, not by visual inspection.
- All code comments and documentation are written in English.
