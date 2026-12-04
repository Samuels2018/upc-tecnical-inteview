import { validateEnv } from './env';

describe('validateEnv', () => {
  const baseEnv = {
    DATABASE_URL: 'postgresql://prueba:prueba123@localhost:5432/productos_upc',
  };

  it('applies safe defaults', () => {
    const env = validateEnv(baseEnv);

    expect(env.NODE_ENV).toBe('development');
    expect(env.API_PORT).toBe(3000);
    expect(env.CORS_ORIGIN).toBe('*');
    expect(env.DB_MIGRATIONS_RUN).toBe(true);
    expect(env.DB_LOGGING).toBe(false);
    expect(env.DB_POOL_SIZE).toBe(10);
    expect(env.CSV_PATH).toBe('../../data/productos.csv');
  });

  it('coerces boolean strings', () => {
    const env = validateEnv({
      ...baseEnv,
      DB_MIGRATIONS_RUN: 'false',
      DB_LOGGING: '1',
    });

    expect(env.DB_MIGRATIONS_RUN).toBe(false);
    expect(env.DB_LOGGING).toBe(true);
  });

  it('rejects a non-PostgreSQL DATABASE_URL', () => {
    expect(() =>
      validateEnv({ ...baseEnv, DATABASE_URL: 'mysql://localhost:3306/productos' }),
    ).toThrow(/DATABASE_URL must be a PostgreSQL connection string/);
  });

  it('rejects an out-of-range port', () => {
    expect(() => validateEnv({ ...baseEnv, API_PORT: '70000' })).toThrow(/API_PORT/);
  });

  it('requires DATABASE_URL', () => {
    expect(() => validateEnv({})).toThrow(/DATABASE_URL/);
  });
});
