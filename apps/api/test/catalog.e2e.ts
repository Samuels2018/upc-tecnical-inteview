import 'reflect-metadata';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import { NestFactory } from '@nestjs/core';
import { Client } from 'pg';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { Product } from '../src/products/product.entity';

const TEST_DATABASE = 'productos_upc_test';
const ADMIN_DATABASE_URL =
  process.env.TEST_ADMIN_DATABASE_URL ?? 'postgresql://prueba:prueba123@localhost:5432/postgres';
const SECRET = 'e2e-test-secret';

/**
 * Real end-to-end check: fresh disposable PostgreSQL database, Nest application
 * initialized from AppModule, HTTP requests through supertest, and persisted
 * data verified with TypeORM. Covers CSV load (phase 2), JWT/roles (phase 3)
 * and product/category CRUD (phase 4).
 */
async function recreateTestDatabase(): Promise<void> {
  const client = new Client({ connectionString: ADMIN_DATABASE_URL });

  await client.connect();

  try {
    await client.query(`DROP DATABASE IF EXISTS "${TEST_DATABASE}" WITH (FORCE)`);
    await client.query(`CREATE DATABASE "${TEST_DATABASE}"`);
  } finally {
    await client.end();
  }
}

async function login(
  server: Server,
  username: string,
  password: string,
  secret = SECRET,
): Promise<string> {
  const response = await request(server)
    .get('/auth/login')
    .query({ username, password })
    .set('X-Jwt-Secret', secret)
    .expect(200);

  assert.equal(typeof response.body.accessToken, 'string');
  assert.ok(response.body.accessToken.length > 0);

  return response.body.accessToken as string;
}

async function main(): Promise<void> {
  await recreateTestDatabase();

  const app = await NestFactory.create(AppModule, { logger: false });
  await app.init();

  try {
    const server = app.getHttpServer();

    // ── Phase 2: public status + CSV load ────────────────────────────────
    const statusResponse = await request(server).get('/').expect(200);
    assert.deepEqual(statusResponse.body, {
      name: 'Catálogo UPC API',
      status: 'running',
    });

    // Phase 8: health endpoint (API + database).
    const health = await request(server).get('/health').expect(200);
    assert.equal(health.body.status, 'ok');
    assert.equal(health.body.info.api.status, 'ok');
    assert.equal(health.body.info.database.status, 'ok');
    assert.deepEqual(health.body.error, {});

    const firstLoad = await request(server).post('/load').expect(200);
    assert.deepEqual(firstLoad.body.categories, { created: 5, existing: 0 });
    assert.deepEqual(firstLoad.body.subCategories, { created: 18, existing: 0 });
    assert.deepEqual(firstLoad.body.products, {
      processed: 120,
      created: 117,
      updated: 0,
      unchanged: 0,
    });
    assert.deepEqual(firstLoad.body.users, { created: 0, updated: 0 });
    assert.ok(firstLoad.body.warnings.length > 0);

    const secondLoad = await request(server).post('/load').expect(200);
    assert.deepEqual(secondLoad.body.products, {
      processed: 120,
      created: 0,
      updated: 0,
      unchanged: 117,
    });

    const repository = app.get(DataSource).getRepository(Product);
    assert.equal(await repository.count(), 117);

    await repository.update({ upcCode: '10433218194' }, { upcDescription: 'stale value' });
    const repairedLoad = await request(server).post('/load').expect(200);
    assert.deepEqual(repairedLoad.body.products, {
      processed: 120,
      created: 0,
      updated: 1,
      unchanged: 116,
    });
    const repaired = await repository.findOneByOrFail({ upcCode: '10433218194' });
    assert.equal(repaired.upcDescription, 'Agua Mineral 1.5L Pack 6');

    // ── Phase 3: login and auth matrix ───────────────────────────────────
    const adminToken = await login(server, 'admin@prueba.local', 'Admin123!');
    const managerToken = await login(server, 'manager@prueba.local', 'Manager123!');

    // Distinct 401 messages
    const unknownUser = await request(server)
      .get('/auth/login')
      .query({ username: 'ghost@prueba.local', password: 'x' })
      .set('X-Jwt-Secret', SECRET)
      .expect(401);
    assert.equal(unknownUser.body.message, 'Usuario no encontrado');

    const wrongPassword = await request(server)
      .get('/auth/login')
      .query({ username: 'admin@prueba.local', password: 'nope' })
      .set('X-Jwt-Secret', SECRET)
      .expect(401);
    assert.equal(wrongPassword.body.message, 'Contraseña incorrecta');
    assert.notEqual(unknownUser.body.message, wrongPassword.body.message);

    const missingSecret = await request(server)
      .get('/auth/login')
      .query({ username: 'admin@prueba.local', password: 'Admin123!' })
      .expect(401);
    assert.equal(missingSecret.body.message, 'Falta el header X-Jwt-Secret');

    // Missing / invalid token on protected reads
    const missingToken = await request(server)
      .get('/products')
      .set('X-Jwt-Secret', SECRET)
      .expect(401);
    assert.match(missingToken.body.message, /Falta el token/);

    const invalidToken = await request(server)
      .get('/products')
      .set('X-Jwt-Secret', SECRET)
      .set('Authorization', 'Bearer not-a-jwt')
      .expect(401);
    assert.match(invalidToken.body.message, /Token inválido/);

    const wrongSecret = await request(server)
      .get('/products')
      .set('X-Jwt-Secret', 'other-secret')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(401);
    assert.match(wrongSecret.body.message, /Token inválido/);

    // Manager may read
    await request(server)
      .get('/products')
      .set('X-Jwt-Secret', SECRET)
      .set('Authorization', `Bearer ${managerToken}`)
      .expect(200);

    // Manager may not mutate (403)
    const managerPost = await request(server)
      .post('/products')
      .set('X-Jwt-Secret', SECRET)
      .send({
        token: managerToken,
        upcCode: '999999999999',
        upcDescription: 'Nope',
        categoryCode: 'BEB',
        subCategoryCode: 'BEB-AGU',
        dateAdded: '2026-01-01T00:00:00Z',
        updatedDate: '2026-01-01T00:00:00Z',
        addedBy: 'manager',
        modifiedBy: 'manager',
      })
      .expect(403);
    assert.equal(managerPost.body.statusCode, 403);

    // Mutations without body token
    await request(server)
      .post('/products')
      .set('X-Jwt-Secret', SECRET)
      .send({ upcCode: '999999999998' })
      .expect(401);

    // ── Phase 4: categories (read-only) ──────────────────────────────────
    const categories = await request(server)
      .get('/categories')
      .set('X-Jwt-Secret', SECRET)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    assert.equal(categories.body.length, 5);
    const beb = categories.body.find((c: { code: string }) => c.code === 'BEB');
    assert.ok(beb);
    assert.ok(Array.isArray(beb.subCategories));
    assert.ok(beb.subCategories.length > 0);
    assert.equal(beb.subCategories[0].categoryCode, 'BEB');

    const subCategories = await request(server)
      .get('/categories/BEB/subcategories')
      .set('X-Jwt-Secret', SECRET)
      .set('Authorization', `Bearer ${managerToken}`)
      .expect(200);
    assert.ok(subCategories.body.length > 0);
    assert.ok(subCategories.body.every((s: { categoryCode: string }) => s.categoryCode === 'BEB'));

    const missingCategory = await request(server)
      .get('/categories/NOPE/subcategories')
      .set('X-Jwt-Secret', SECRET)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(404);
    assert.equal(missingCategory.body.statusCode, 404);

    // ── Phase 4: product list + detail (ISO UTC, 12-digit UPC) ───────────
    const list = await request(server)
      .get('/products')
      .query({ limit: 5 })
      .set('X-Jwt-Secret', SECRET)
      .set('Authorization', `Bearer ${managerToken}`)
      .expect(200);
    assert.equal(list.body.length, 5);
    for (const product of list.body) {
      assert.match(product.upcCode, /^\d{12}$/);
      assert.match(product.dateAdded, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
      assert.match(product.updatedDate, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
    }

    const filtered = await request(server)
      .get('/products')
      .query({ categoryCode: 'BEB', limit: 3 })
      .set('X-Jwt-Secret', SECRET)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    assert.ok(filtered.body.length > 0);
    assert.ok(filtered.body.every((p: { categoryCode: string }) => p.categoryCode === 'BEB'));

    const detail = await request(server)
      .get('/products')
      .query({ limit: 1 })
      .set('X-Jwt-Secret', SECRET)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const sampleId = detail.body[0].id as string;

    const one = await request(server)
      .get(`/products/${sampleId}`)
      .set('X-Jwt-Secret', SECRET)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    assert.equal(one.body.id, sampleId);

    await request(server)
      .get('/products/00000000-0000-0000-0000-000000000000')
      .set('X-Jwt-Secret', SECRET)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(404);

    // ── Phase 4: create / update / patch / delete ────────────────────────
    const createBody = {
      token: adminToken,
      upcCode: '000111222333',
      upcDescription: 'Producto creado en e2e',
      categoryCode: 'SNK',
      subCategoryCode: 'SNK-GEN',
      dateAdded: '2026-03-01T10:00:00Z',
      updatedDate: '2026-03-01T10:00:00Z',
      addedBy: 'admin@prueba.local',
      modifiedBy: 'admin@prueba.local',
    };

    const created = await request(server)
      .post('/products')
      .set('X-Jwt-Secret', SECRET)
      .send(createBody)
      .expect(201);
    assert.equal(created.body.upcCode, '000111222333');
    assert.equal(created.body.categoryCode, 'SNK');
    const createdId = created.body.id as string;

    // Unique UPC → 409
    const duplicate = await request(server)
      .post('/products')
      .set('X-Jwt-Secret', SECRET)
      .send({ ...createBody, upcDescription: 'Duplicado' })
      .expect(409);
    assert.equal(duplicate.body.statusCode, 409);
    assert.match(duplicate.body.message, /ya está registrado/);

    // Subcategory from another category → 400
    const inconsistent = await request(server)
      .post('/products')
      .set('X-Jwt-Secret', SECRET)
      .send({ ...createBody, upcCode: '000111222334', subCategoryCode: 'BEB-AGU' })
      .expect(400);
    assert.match(inconsistent.body.message, /pertenece a/);

    // Missing category → 400
    await request(server)
      .post('/products')
      .set('X-Jwt-Secret', SECRET)
      .send({ ...createBody, upcCode: '000111222335', categoryCode: 'ZZZ' })
      .expect(400);

    // Zod validation → 400 with details
    const invalidBody = await request(server)
      .post('/products')
      .set('X-Jwt-Secret', SECRET)
      .send({ token: adminToken, upcCode: '123' })
      .expect(400);
    assert.equal(invalidBody.body.message, 'Validation failed');
    assert.ok(Array.isArray(invalidBody.body.details));
    assert.ok(invalidBody.body.details.length > 0);

    // PUT full update
    const updated = await request(server)
      .put(`/products/${createdId}`)
      .set('X-Jwt-Secret', SECRET)
      .send({
        ...createBody,
        upcDescription: 'Producto actualizado',
        updatedDate: '2026-03-02T12:00:00Z',
      })
      .expect(200);
    assert.equal(updated.body.upcDescription, 'Producto actualizado');

    // PATCH partial
    const patched = await request(server)
      .patch(`/products/${createdId}`)
      .set('X-Jwt-Secret', SECRET)
      .send({ token: adminToken, upcDescription: 'Solo descripción' })
      .expect(200);
    assert.equal(patched.body.upcDescription, 'Solo descripción');
    assert.equal(patched.body.upcCode, '000111222333');

    // Manager blocked on PUT/PATCH/DELETE
    await request(server)
      .put(`/products/${createdId}`)
      .set('X-Jwt-Secret', SECRET)
      .send({ ...createBody, token: managerToken })
      .expect(403);
    await request(server)
      .patch(`/products/${createdId}`)
      .set('X-Jwt-Secret', SECRET)
      .send({ token: managerToken, upcDescription: 'x' })
      .expect(403);
    await request(server)
      .delete(`/products/${createdId}`)
      .set('X-Jwt-Secret', SECRET)
      .send({ token: managerToken })
      .expect(403);

    // DELETE
    await request(server)
      .delete(`/products/${createdId}`)
      .set('X-Jwt-Secret', SECRET)
      .send({ token: adminToken })
      .expect(200);
    await request(server)
      .get(`/products/${createdId}`)
      .set('X-Jwt-Secret', SECRET)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(404);

    // GET /:id/delete convenience route
    const forDelete = await request(server)
      .post('/products')
      .set('X-Jwt-Secret', SECRET)
      .send({ ...createBody, upcCode: '000111222336' })
      .expect(201);
    const forDeleteId = forDelete.body.id as string;

    await request(server)
      .get(`/products/${forDeleteId}/delete`)
      .set('X-Jwt-Secret', SECRET)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    await request(server)
      .get(`/products/${forDeleteId}`)
      .set('X-Jwt-Secret', SECRET)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(404);

    // Manager blocked on GET delete
    const managerDelete = await request(server)
      .get(`/products/${sampleId}/delete`)
      .set('X-Jwt-Secret', SECRET)
      .set('Authorization', `Bearer ${managerToken}`)
      .expect(403);
    assert.equal(managerDelete.body.statusCode, 403);

    // ── N+1: list query count stays constant regardless of page size ─────
    const dataSource = app.get(DataSource);
    const originalQuery = dataSource.query.bind(dataSource);
    let queryCount = 0;
    (dataSource as unknown as { query: typeof dataSource.query }).query = ((
      ...args: Parameters<typeof originalQuery>
    ) => {
      queryCount += 1;
      return originalQuery(...args);
    }) as typeof dataSource.query;

    try {
      queryCount = 0;
      await request(server)
        .get('/products')
        .set('X-Jwt-Secret', SECRET)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      const listQueries = queryCount;

      queryCount = 0;
      await request(server)
        .get('/products')
        .query({ limit: 50 })
        .set('X-Jwt-Secret', SECRET)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      const largerListQueries = queryCount;

      // One SELECT (with joins) for the list — not one per product.
      assert.ok(listQueries <= 3, `list used ${listQueries} queries`);
      assert.equal(
        largerListQueries,
        listQueries,
        'query count must not grow with result size (no N+1)',
      );

      queryCount = 0;
      await request(server)
        .get('/categories')
        .set('X-Jwt-Secret', SECRET)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      assert.ok(queryCount <= 3, `categories used ${queryCount} queries`);
    } finally {
      (dataSource as unknown as { query: typeof originalQuery }).query = originalQuery;
    }

    assert.equal(await repository.count(), 117);

    console.log(
      'E2E passed: CSV load idempotent, JWT login/roles matrix, product CRUD, ' +
        'categories read-only, health, Zod/409/400 errors and N+1-free list queries.',
    );
  } finally {
    await app.close();
  }
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
