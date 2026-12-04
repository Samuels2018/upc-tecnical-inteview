# Scalability and future recommendations

This document describes how the UPC Product Catalog should evolve from a single-server
deployment to a production system that can absorb more users, more traffic and more data.
It is intentionally pragmatic: start simple, measure, then scale the bottleneck.

## 1. Starting point (current design)

The application is designed to run on **one host** with a small footprint:

| Component     | Today                                     | Why it is enough                          |
| ------------- | ----------------------------------------- | ----------------------------------------- |
| PostgreSQL 16 | Single instance, volume `pgdata`          | ~117 products, two demo users             |
| NestJS API    | Single Node process (`node dist/main.js`) | I/O-bound CRUD, pool of 10 connections    |
| Next.js       | Single `next start` process               | Mostly client-side catalog UI             |
| Auth          | Stateless HS256 JWT, secret per request   | No server session store                   |
| CSV load      | One-shot CLI / `POST /load`               | Bootstrap only, not a continuous pipeline |

Rough capacity of this shape (order of magnitude, not a benchmark):

- Tens of concurrent users with p95 latency well under 200 ms on a laptop-class VM.
- Catalog fits comfortably in memory; list queries are single JOINs.
- Bottlenecks appear first at **database connection pool size** and **single Node event loop**.

## 2. Growth stages

### Stage A — Harden the single box (days)

Do this before buying more machines:

1. **Connection pooling in front of Postgres**
   - Replace direct app→Postgres connections with PgBouncer (transaction pooling).
   - Keep `DB_POOL_SIZE` modest (for example 10–20 per API replica) and raise
     `max_connections` only as needed.
2. **Reverse proxy**
   - Put nginx or Caddy in front of API and web: TLS termination, gzip/brotli,
     static caching for Next.js assets, request buffering.
3. **Structured logs and metrics**
   - Emit JSON logs with request id, user id, route, status and duration.
   - Export Prometheus metrics (`http_request_duration_seconds`, DB pool stats).
4. **Backups**
   - Nightly `pg_dump` + WAL archiving (or cloud provider automated backups).
   - Test restore into a disposable database monthly.
5. **Rate limiting**
   - Limit `POST /auth/login` per IP and per username to slow credential stuffing.
   - Limit `POST /load` so it cannot be spammed (it is public by design).

### Stage B — Vertical scale + read replicas (weeks)

When p95 grows or a single Node process saturates CPU:

1. **API replicas behind a load balancer**
   - The API is already stateless (JWT in the client), so running 2–4 identical
     containers is a configuration change, not a rewrite.
   - Use sticky sessions only if you later add in-memory caches; avoid them if possible.
2. **Postgres read replica**
   - Route `GET /products`, `GET /categories` to a replica; keep writes on the primary.
   - Accept eventual consistency for list pages (usually fine for a catalog).
3. **Postgres primary tuning**
   - Review `shared_buffers`, `work_mem`, `effective_cache_size` against real traffic.
   - Keep the existing indexes (`upc_code` unique, `category_code`, `sub_category_code`,
     `date_added`, `updated_date`); add composite indexes only after `EXPLAIN ANALYZE`.
4. **Object storage for exports/imports**
   - Large CSV uploads move to S3-compatible storage; the API only orchestrates.

### Stage C — Horizontal scale and async work (months)

When one database or one API tier is no longer enough:

1. **API on Kubernetes or a managed container service**
   - Horizontal Pod Autoscaler on CPU/RPM; readiness probe already exists
     (`GET /health` checks API + database).
   - Separate deploy pipelines for API and web (GitHub Actions already builds both images).
2. **Split hot paths**
   - Product search/list becomes a dedicated read service or is served from
     Elasticsearch/OpenSearch if free-text search grows beyond `ILIKE`.
   - CSV import moves to a background worker (BullMQ / SQS) so `POST /load` returns
     `202 Accepted` with a job id instead of blocking.
3. **Caching**
   - Redis for:
     - category/subcategory taxonomy (rarely changes, read on every form),
     - product list pages keyed by filters (short TTL, invalidate on write),
     - login rate-limit counters.
4. **Session/auth evolution (when leaving the challenge constraints)**
   - Move to a **server-side secret** and standard `Authorization: Bearer` only.
   - Add token expiry + refresh tokens (the brief currently forbids expiry).
   - Store password hashes (Argon2id) and enforce MFA for admin roles.
5. **Data model at scale**
   - Partition `products` by `date_added` or by category when the table exceeds
     tens of millions of rows.
   - Archive soft-deleted products to a history table.
6. **Multi-region**
   - Read replicas per region; API pods per region; CDN in front of the web app.
   - Conflict policy for concurrent product edits: optimistic locking
     (`version` column or `updated_at` compare-and-swap).

## 3. What to measure before each scale step

| Metric                | Alert threshold (example)        | Action                              |
| --------------------- | -------------------------------- | ----------------------------------- |
| API p95 latency       | > 300 ms for 5 min               | Profile slow queries, add cache     |
| DB CPU                | > 70 % sustained                 | Indexes, replica, vertical upgrade  |
| DB connections in use | > 80 % of pool                   | PgBouncer, reduce pool per pod      |
| HTTP 5xx rate         | > 0.5 %                          | Rollback, fix exception filter/logs |
| Login 401 rate        | Spike                            | Rate limit, check secret rotation   |
| List query time       | > 50 ms for 117 rows → will grow | EXPLAIN, pagination defaults        |

Never scale blindly: capture a baseline with `npm run verify`, `/health`, and a short
load test (for example `k6` or `autocannon`) against a staging copy of production data.

## 4. Cost and complexity trade-offs

| Choice                           | Pros                              | Cons                                          |
| -------------------------------- | --------------------------------- | --------------------------------------------- |
| Stay single-node longest         | Simple ops, cheap                 | Hard ceiling on traffic                       |
| Read replica early               | Cheap read scale                  | Replication lag, app routing logic            |
| Redis cache                      | Big latency win on taxonomy/lists | Invalidation bugs, extra ops                  |
| Kubernetes                       | Standard autoscaling              | Learning and maintenance cost                 |
| Elasticsearch                    | Powerful search                   | Another cluster to run; overkill for 117 rows |
| Managed Postgres (RDS/Cloud SQL) | Backups, failover, patches        | Vendor lock-in, higher cost                   |

**Recommendation for this product:** stay on Stage A until real users arrive, then move
API + web to a managed container platform with managed Postgres (Stage B). Only introduce
Kubernetes and dedicated search when metrics show a clear bottleneck that caching and a
replica cannot solve.

## 5. Security scale checklist

- Replace the public `X-Jwt-Secret` model with a server-held secret when the frontend
  is no longer required to choose it (challenge constraint today).
- Rotate demo credentials; never ship `Admin123!` outside the challenge.
- Enable TLS everywhere; HSTS on the web origin.
- Principle of least privilege: DB user for migrations ≠ runtime user if possible.
- Audit log for product mutations (`added_by` / `modified_by` already exist; add
  `audit_events` table for who changed what and when).
- Dependency and image scanning in CI (add `npm audit` and a Docker scan step).

## 6. Suggested roadmap summary

```
Now          Stage A              Stage B                 Stage C
────         ───────              ──────                  ───────
1 VM         + proxy, pgbouncer   + replicas, Redis       + k8s / managed
1 Postgres   + metrics, backups   + read replica          + workers, search
1 API        + rate limits        + 2–4 API pods          + partitioning
1 Web        + CI image scan      + managed Postgres      + multi-region
```

Each step should be gated by measurements and by the existing verification suite
(`npm run verify`, `npm run test:e2e`, `/health` smoke checks in `make smoke`).
