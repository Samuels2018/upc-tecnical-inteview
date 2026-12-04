# Frontend architecture

Next.js (App Router) application that manages the UPC catalog. Mandatory stack: **React + Next.js** talking to the NestJS API.

## High-level diagram

```
┌──────────────────────────────────────────────────────────────┐
│  Next.js (App Router, client components for session/CRUD)    │
│                                                              │
│  layout.tsx                                                  │
│    └── SessionProvider  (lib/session.tsx)                    │
│          ├── token in localStorage (upc_access_token)        │
│          ├── decodeJwtPayload → { sub, username, role }      │
│          └── login / logout / handleUnauthorized             │
│                                                              │
│  Routes                                                      │
│    /login              public login form                     │
│    /                   catalog list (Protected)              │
│    /products/:id       detail (Protected)                    │
│    /products/new       create form (Protected, admin UI)     │
│    /products/:id/edit  edit form (Protected, admin UI)       │
│    /health             API+DB status panel (Protected)       │
│                                                              │
│  Components                                                  │
│    AppHeader · Protected · ProductForm                       │
│                                                              │
│  lib/api.ts  ──────────────────────────────────────────────► │ NestJS API
│    always X-Jwt-Secret                                       │  :3000
│    GET → Authorization: Bearer                               │
│    mutations → body.token                                    │
│    errors → ApiCallError (shared apiError message/details)   │
└──────────────────────────────────────────────────────────────┘
```

## Layer responsibilities

| Layer       | File(s)                           | Role                                                                          |
| ----------- | --------------------------------- | ----------------------------------------------------------------------------- |
| Env         | `src/lib/env.ts`                  | Zod-validate `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_JWT_SECRET` at build/runtime |
| HTTP        | `src/lib/api.ts`                  | Single fetch wrapper, query builder, typed endpoints, `ApiCallError`          |
| Session     | `src/lib/session.tsx`             | React context: restore token, login, logout, 401 clear                        |
| Route guard | `src/components/protected.tsx`    | Redirect to `/login` when no token                                            |
| UI shell    | `src/components/app-header.tsx`   | User, role badge, logout                                                      |
| Forms       | `src/components/product-form.tsx` | Create/edit, dependent Category→SubCategory, duplicate UPC warning            |
| Pages       | `src/app/**`                      | Next.js App Router pages                                                      |

## Auth flow

1. User submits `/login` → `POST`-style login via `GET /auth/login` with `X-Jwt-Secret`.
2. API returns `{ accessToken }` (HS256, no expiry, includes `role`).
3. Token stored in **`localStorage`** key `upc_access_token`.
4. On mount, `SessionProvider` restores the token and decodes claims (no server round-trip).
5. Every API call attaches `X-Jwt-Secret`; reads use Bearer, mutations put `token` in the body.
6. On **401**, callers can invoke `handleUnauthorized()` → token cleared → redirect to login.
7. **Logout** removes the key and resets context state.

## Role-aware UI

- `admin`: list, detail, New product, Edit, Delete (confirmation modal).
- `manager`: list + detail only; write controls hidden; form submit disabled with read-only message.
- Enforcement is **also** server-side (403); UI only avoids offering forbidden actions.

## Product form rules (HU-02 / HU-E3)

- Category select loads from `GET /categories`; SubCategory options filtered by selected category.
- Client checks `upcCode` against the full product list (`GET /products?limit=500`) for an **early duplicate warning** before submit (server still returns 409).
- Required fields validated client-side; server Zod returns 400 with `details` shown as form errors.
- `DateAdded`, `UpdatedDate`, `AddedBy`, `ModifiedBy` are sent as displayed (UTC ISO).

## State management choice

No Redux/Zustand: session context + local component state is enough for two roles and a handful of pages (YAGNI). See root `SCALABILITY.md` if the app grows.

## Styling

Tailwind CSS 4 via `@tailwindcss/turbopack` (already in the stack). Responsive tables/forms with mobile-friendly breakpoints; no component library.

## Testing

- **Vitest + Testing Library** (`src/**/*.test.tsx`):
  - login success/error paths
  - product form: dependent selects, duplicate UPC warning, validation, manager read-only
  - API client helpers: JWT decode, role helpers, `ApiCallError`
- Run: `npm run test -w @upc/web`

## Build / runtime

- Dev: `next dev --port 3001` (or `make dev` from root).
- Prod Docker: Next **standalone** output (`output: 'standalone'`), multi-stage image, healthcheck on `/`.
- `NEXT_PUBLIC_*` are inlined at **build time** — pass as Docker build args (see `docker-compose.yml`).
