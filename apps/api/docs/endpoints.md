# API endpoints

Base URL (local): `http://localhost:3000`  
Every request must include header **`X-Jwt-Secret`** (value = frontend `NEXT_PUBLIC_JWT_SECRET` / demo `upc-catalogo-demo-secret-2026`).

**Token placement (brief):**

- **GET** → `Authorization: Bearer <accessToken>`
- **POST / PUT / PATCH / DELETE** → JSON body field `"token": "<accessToken>"`
- Login and `/load` and `/health` and `/` → no access token (public)

**Roles:** `admin` = full CRUD · `manager` = GET only (mutations → **403**).

---

## Public

| Method | Path          | Description                          | Body / Query                            | Success                                  |
| ------ | ------------- | ------------------------------------ | --------------------------------------- | ---------------------------------------- |
| GET    | `/`           | Service info                         | —                                       | `200` `{ name, status }`                 |
| GET    | `/health`     | API + DB health (HU-E2)              | —                                       | `200` `{ status, info, error, details }` |
| GET    | `/auth/login` | Login (HU-03)                        | `?username=&password=` + `X-Jwt-Secret` | `200` `{ accessToken }`                  |
| POST   | `/load`       | Initial CSV load, idempotent (HU-01) | — (no token)                            | `200` load summary                       |

### Login errors

| Case                   | Status | `message`                       |
| ---------------------- | ------ | ------------------------------- |
| Missing `X-Jwt-Secret` | 401    | `Falta el header X-Jwt-Secret`  |
| Unknown user           | 401    | `Usuario no encontrado`         |
| Wrong password         | 401    | `Contraseña incorrecta`         |
| Missing query fields   | 400    | `Validation failed` + `details` |

### `POST /load` summary shape

```json
{
  "categories": { "created": 5, "existing": 0 },
  "subCategories": { "created": 18, "existing": 0 },
  "products": { "processed": 120, "created": 117, "updated": 0, "unchanged": 0 },
  "users": { "created": 0, "updated": 0 },
  "warnings": [{ "row": 11, "code": "DUPLICATE_UPC", "message": "..." }]
}
```

Second run: `created: 0`, `unchanged: <count>` (no duplicates).

---

## Products (authenticated)

| Method | Path                   | Token        | Role           | Success                       | Notes                                                                 |
| ------ | ---------------------- | ------------ | -------------- | ----------------------------- | --------------------------------------------------------------------- |
| GET    | `/products`            | Bearer       | admin, manager | `200` array                   | Query: `limit`, `offset`, `categoryCode`, `subCategoryCode`, `search` |
| GET    | `/products/:id`        | Bearer       | admin, manager | `200` product                 | `404` if unknown id                                                   |
| POST   | `/products`            | body `token` | admin          | `201` product                 | Unique UPC → **409**; bad taxonomy → **400**; Zod → **400**           |
| PUT    | `/products/:id`        | body `token` | admin          | `200` product                 | Full replace of write fields                                          |
| PATCH  | `/products/:id`        | body `token` | admin          | `200` product                 | Partial update                                                        |
| DELETE | `/products/:id`        | body `token` | admin          | `200` `{ id, deleted: true }` | Then `404` on read                                                    |
| GET    | `/products/:id/delete` | Bearer       | admin          | `200` `{ id, deleted: true }` | Convenience delete from table link (brief)                            |

### Product object

```json
{
  "id": "uuid",
  "upcCode": "010433218194",
  "upcDescription": "Agua Mineral 1.5L Pack 6",
  "categoryCode": "BEB",
  "subCategoryCode": "BEB-AGU",
  "dateAdded": "2026-01-15T14:30:00Z",
  "updatedDate": "2026-01-15T14:30:00Z",
  "addedBy": "admin@prueba.local",
  "modifiedBy": "admin@prueba.local"
}
```

- `upcCode`: exactly 12 digits (string; leading zeros kept).
- Dates: **UTC ISO 8601** (`YYYY-MM-DDTHH:mm:ssZ`).

### Product write body (POST / PUT; PATCH accepts partial + `token`)

```json
{
  "token": "<accessToken>",
  "upcCode": "000111222333",
  "upcDescription": "Product name",
  "categoryCode": "BEB",
  "subCategoryCode": "BEB-AGU",
  "dateAdded": "2026-03-01T10:00:00Z",
  "updatedDate": "2026-03-01T10:00:00Z",
  "addedBy": "admin@prueba.local",
  "modifiedBy": "admin@prueba.local"
}
```

### Product error matrix

| Case                         | Status | Example `message`                     |
| ---------------------------- | ------ | ------------------------------------- |
| No / invalid token           | 401    | `Falta el token…` / `Token inválido…` |
| Manager mutation             | 403    | `Rol manager no tiene permiso…`       |
| Unknown id                   | 404    | `Producto con id … no existe`         |
| Duplicate UPC                | 409    | `El UPC … ya está registrado (id …)`  |
| Subcategory ≠ category       | 400    | `La subcategoría … pertenece a …`     |
| Missing category/subcategory | 400    | `La categoría … no existe…`           |
| Missing/invalid fields       | 400    | `Validation failed` + `details[]`     |

---

## Categories (authenticated, read-only)

| Method | Path                                      | Token  | Role           | Success                                                      |
| ------ | ----------------------------------------- | ------ | -------------- | ------------------------------------------------------------ |
| GET    | `/categories`                             | Bearer | admin, manager | `200` `[{ code, subCategories: [{ code, categoryCode }] }]`  |
| GET    | `/categories/:categoryCode/subcategories` | Bearer | admin, manager | `200` `[{ code, categoryCode }]` · `404` if category unknown |

No create/update/delete for categories (out of scope per brief).

---

## Auth errors (products/categories without valid token)

| Case                         | Status |
| ---------------------------- | ------ |
| Missing `X-Jwt-Secret`       | 401    |
| Missing token                | 401    |
| Invalid token / wrong secret | 401    |

---

## curl cheat sheet

```bash
SECRET='upc-catalogo-demo-secret-2026'
API='http://localhost:3000'

# Login
TOKEN=$(curl -s -H "X-Jwt-Secret: $SECRET" \
  "$API/auth/login?username=admin@prueba.local&password=Admin123!" \
  | node -e "let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>console.log(JSON.parse(d).accessToken))")

# List (Bearer)
curl -H "X-Jwt-Secret: $SECRET" -H "Authorization: Bearer $TOKEN" "$API/products?limit=5"

# Create (token in body)
curl -X POST -H "X-Jwt-Secret: $SECRET" -H 'Content-Type: application/json' \
  -d "{\"token\":\"$TOKEN\",\"upcCode\":\"000111222333\",\"upcDescription\":\"Demo\",\"categoryCode\":\"BEB\",\"subCategoryCode\":\"BEB-AGU\",\"dateAdded\":\"2026-03-01T10:00:00Z\",\"updatedDate\":\"2026-03-01T10:00:00Z\",\"addedBy\":\"admin\",\"modifiedBy\":\"admin\"}" \
  "$API/products"

# Categories
curl -H "X-Jwt-Secret: $SECRET" -H "Authorization: Bearer $TOKEN" "$API/categories"

# Health (no auth)
curl "$API/health"
```

---

## Mapping to user stories

| HU    | Endpoints                                              |
| ----- | ------------------------------------------------------ |
| HU-01 | `POST /load`, `GET /categories*`                       |
| HU-02 | Full `/products*` CRUD + validation errors             |
| HU-03 | `GET /auth/login`, 401 on protected routes             |
| HU-04 | GET allowed for manager; mutations 403                 |
| HU-E1 | Jest + e2e suites (`npm run test`, `npm run test:e2e`) |
| HU-E2 | `GET /health` + Docker healthcheck                     |
| HU-E3 | Categories nested for dependent UI (frontend)          |
