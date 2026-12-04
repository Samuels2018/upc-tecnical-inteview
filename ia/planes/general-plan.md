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
│   │   │   ├── users/          # entity and seed
│   │   │   ├── database/       # data source and migrations
│   │   │   ├── common/         # filters, pipes, decorators
│   │   │   └── config/         # Zod-validated environment
│   │   └── test/               # e2e with real PostgreSQL
│   └── web/            # Next.js App Router
│       └── src/
│           ├── app/            # login and catalog
│           ├── components/     # UI
│           ├── lib/            # env, api client, session
│           └── test/           # Vitest + Testing Library
├── packages/
│   └── contracts/      # shared Zod schemas
├── data/productos.csv
├── docker-compose.yml
├── Makefile
├── FASES.md
└── ia/
```

## Phases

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
| 8     | `/health`, Docker, README and delivery        | HU-E2               |

## Cross-cutting rules

- No N+1: relationships resolved with joins/eager loading and paginated lists where applicable.
- Dates always UTC ISO 8601.
- UPC: `BIGINT` in the database, 12-digit string in JSON.
- Validation at the boundary (Zod) and business rules in the domain/service layer.
- Errors include a technical message and `details`.
- Every change is verified by running commands, not by visual inspection.
- All code comments and documentation are written in English.
