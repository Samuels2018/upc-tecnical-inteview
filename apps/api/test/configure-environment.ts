/**
 * Must be imported before AppModule so ConfigModule sees the test database and
 * CSV path. The e2e database is disposable and recreated on every run.
 */
const TEST_DATABASE = 'productos_upc_test';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? `postgresql://prueba:prueba123@localhost:5432/${TEST_DATABASE}`;
process.env.DB_MIGRATIONS_RUN = 'true';
process.env.DB_LOGGING = 'false';
process.env.CSV_PATH = process.env.TEST_CSV_PATH ?? '../../data/productos.csv';
