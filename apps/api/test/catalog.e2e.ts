import 'reflect-metadata';
import assert from 'node:assert/strict';
import { NestFactory } from '@nestjs/core';
import { Client } from 'pg';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { Product } from '../src/products/product.entity';

const TEST_DATABASE = 'productos_upc_test';
const ADMIN_DATABASE_URL =
  process.env.TEST_ADMIN_DATABASE_URL ?? 'postgresql://prueba:prueba123@localhost:5432/postgres';

/**
 * Real end-to-end check: fresh disposable PostgreSQL database, Nest application
 * initialized from AppModule, HTTP requests through supertest, and persisted
 * data verified with TypeORM.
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

async function main(): Promise<void> {
  await recreateTestDatabase();

  const app = await NestFactory.create(AppModule, { logger: false });
  await app.init();

  try {
    const server = app.getHttpServer();

    const statusResponse = await request(server).get('/').expect(200);
    assert.deepEqual(statusResponse.body, {
      name: 'Catálogo UPC API',
      status: 'running',
    });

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
    assert.deepEqual(secondLoad.body.categories, { created: 0, existing: 5 });
    assert.deepEqual(secondLoad.body.subCategories, { created: 0, existing: 18 });
    assert.deepEqual(secondLoad.body.products, {
      processed: 120,
      created: 0,
      updated: 0,
      unchanged: 117,
    });

    const repository = app.get(DataSource).getRepository(Product);
    assert.equal(await repository.count(), 117);

    // Exercise the batch update path: corrupt one row, reload, and expect a single update.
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

    const paddedUpc = await repository.findOneByOrFail({ upcCode: '10433218194' });
    assert.equal(paddedUpc.upcDescription, 'Agua Mineral 1.5L Pack 6');
    assert.equal(paddedUpc.categoryCode, 'BEB');
    assert.equal(paddedUpc.subCategoryCode, 'BEB-AGU');

    const clampedDate = await repository.findOneByOrFail({ upcCode: '911718227828' });
    assert.equal(clampedDate.dateAdded.toISOString(), '2026-02-28T10:00:00.000Z');

    const mergedDescription = await repository.findOneByOrFail({ upcCode: '930103105183' });
    assert.equal(mergedDescription.upcDescription, 'Cereal Maíz Azucarado 500g, Pack 2');

    console.log(
      'E2E passed: 120 CSV rows processed, 117 unique products persisted, reload idempotent and batch update repaired.',
    );
  } finally {
    await app.close();
  }
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
