# Frontend routes and API usage

Base API URL: `NEXT_PUBLIC_API_URL` (default `http://localhost:3000`).  
All API calls send header **`X-Jwt-Secret: NEXT_PUBLIC_JWT_SECRET`**.

## Pages (routes)

| Route                | Access                   | Purpose                                                     |
| -------------------- | ------------------------ | ----------------------------------------------------------- |
| `/login`             | public                   | Username/password form; stores JWT in `localStorage`        |
| `/`                  | authenticated            | Product catalog: table, search, category filter, pagination |
| `/products/:id`      | authenticated            | Product detail                                              |
| `/products/new`      | authenticated (admin UI) | Create form + early duplicate UPC check                     |
| `/products/:id/edit` | authenticated (admin UI) | Edit form                                                   |
| `/health`            | authenticated            | Shows API + database health from `GET /health`              |

Unauthenticated visits to protected routes → redirect to `/login`.

## Client API module (`src/lib/api.ts`)

| Function                           | HTTP   | Auth header/body             | Backend path                      |
| ---------------------------------- | ------ | ---------------------------- | --------------------------------- |
| `login(username, password)`        | GET    | `X-Jwt-Secret` only          | `/auth/login?username=&password=` |
| `fetchProducts(bearer, query?)`    | GET    | Bearer                       | `/products`                       |
| `fetchProduct(bearer, id)`         | GET    | Bearer                       | `/products/:id`                   |
| `createProduct(token, body)`       | POST   | body `token`                 | `/products`                       |
| `updateProduct(token, id, body)`   | PUT    | body `token`                 | `/products/:id`                   |
| `patchProduct(token, id, body)`    | PATCH  | body `token`                 | `/products/:id`                   |
| `deleteProduct(token, id)`         | DELETE | body `token`                 | `/products/:id`                   |
| `fetchCategories(bearer)`          | GET    | Bearer                       | `/categories`                     |
| `fetchSubCategories(bearer, code)` | GET    | Bearer                       | `/categories/:code/subcategories` |
| `fetchHealth()`                    | GET    | `X-Jwt-Secret` only (public) | `/health`                         |

Errors are thrown as **`ApiCallError`** with `statusCode`, `message` (from API `apiError`), `details`, `path`.

## UI behaviours mapped to the brief

| Brief item                                                    | Where                                                      |
| ------------------------------------------------------------- | ---------------------------------------------------------- |
| List columns (description, UPC, category, subcategory, dates) | `/` table                                                  |
| Detail view                                                   | `/products/:id`                                            |
| Create/edit form with audit fields                            | `ProductForm`                                              |
| Dependent Category → SubCategory                              | `ProductForm` selects                                      |
| Early duplicate UPC warning                                   | `knownUpcs` set from full list on `/products/new`          |
| Delete confirmation                                           | Modal on `/` (admin only)                                  |
| Manager: no create/edit/delete buttons                        | Role checks in list/detail/form                            |
| Token in body on mutations                                    | `apiFetch` for POST/PUT/PATCH/DELETE                       |
| Token in Bearer on GET                                        | `apiFetch` for GET                                         |
| 401 handling                                                  | `ApiCallError.statusCode === 401` → redirect/clear session |

## Example session lifecycle

```text
/login  →  GET /auth/login + X-Jwt-Secret
        →  localStorage.upc_access_token = accessToken
        →  navigate to /

/       →  GET /categories + Bearer
        →  GET /products?limit=500 + Bearer
        →  render table (role-aware actions)

Create  →  POST /products  body: { ...fields, token }
        →  201 → refresh list

Logout  →  remove localStorage key → /login
```
