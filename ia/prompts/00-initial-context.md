# Prompt 00 — Initial context

## User input (summary of the literal request)

> Full-stack technical challenge: UPC product catalog.
> Mandatory stack: NestJS (API), Next.js (frontend) and PostgreSQL.
> Deliver a public repository, incremental commit history and an `ia/` folder.
>
> Candidate working rules:
> 1. Everything must be tested and solid.
> 2. Use Zod to validate `.env` data.
> 3. Use Husky to validate everything before pushing.
> 4. Use Biome as the linter/formatter (simpler and more convenient).
> 5. Create a phases file at the root and, after each phase, ask whether to continue with the next
>    one, crossing out completed phases.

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

These observations become normalization rules and tests, not "ignored data".
