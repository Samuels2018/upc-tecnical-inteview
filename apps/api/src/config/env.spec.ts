import { validateEnv } from './env';

describe('validateEnv', () => {
  const baseEnv = {
    DATABASE_URL: 'postgresql://prueba:prueba123@localhost:5432/productos_upc',
  };

  it('aplica valores por defecto seguros', () => {
    const env = validateEnv(baseEnv);

    expect(env.NODE_ENV).toBe('development');
    expect(env.API_PORT).toBe(3000);
    expect(env.CORS_ORIGIN).toBe('*');
    expect(env.DB_MIGRATIONS_RUN).toBe(true);
    expect(env.DB_LOGGING).toBe(false);
    expect(env.DB_POOL_SIZE).toBe(10);
  });

  it('convierte booleanos representados como strings', () => {
    const env = validateEnv({
      ...baseEnv,
      DB_MIGRATIONS_RUN: 'false',
      DB_LOGGING: '1',
    });

    expect(env.DB_MIGRATIONS_RUN).toBe(false);
    expect(env.DB_LOGGING).toBe(true);
  });

  it('rechaza una DATABASE_URL que no es PostgreSQL', () => {
    expect(() =>
      validateEnv({ ...baseEnv, DATABASE_URL: 'mysql://localhost:3306/productos' }),
    ).toThrow(/DATABASE_URL debe ser una URL de PostgreSQL/);
  });

  it('rechaza un puerto fuera de rango', () => {
    expect(() => validateEnv({ ...baseEnv, API_PORT: '70000' })).toThrow(/API_PORT/);
  });

  it('exige DATABASE_URL', () => {
    expect(() => validateEnv({})).toThrow(/DATABASE_URL/);
  });
});
