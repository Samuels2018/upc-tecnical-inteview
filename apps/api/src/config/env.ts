import { z } from 'zod';

/**
 * Strict API environment validation.
 *
 * Runs at startup (ConfigModule.validate). If a variable is missing or has an
 * invalid format, the process fails immediately with a readable message instead
 * of failing later with a cryptic connection error.
 */

const booleanFromEnv = z
  .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
  .transform((value) => (typeof value === 'boolean' ? value : value === 'true' || value === '1'));

export const apiEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  DATABASE_URL: z
    .string()
    .trim()
    .regex(/^postgres(ql)?:\/\//, 'DATABASE_URL must be a PostgreSQL connection string'),
  CORS_ORIGIN: z.string().trim().min(1).default('*'),
  DB_MIGRATIONS_RUN: booleanFromEnv.default(true),
  DB_LOGGING: booleanFromEnv.default(false),
  DB_POOL_SIZE: z.coerce.number().int().min(1).max(100).default(10),
  CSV_PATH: z.string().trim().min(1).default('../../data/productos.csv'),
});

export type ApiEnv = z.infer<typeof apiEnvSchema>;

export function validateEnv(raw: Record<string, unknown>): ApiEnv {
  const parsed = apiEnvSchema.safeParse(raw);

  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `  - ${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${details}`);
  }

  return parsed.data;
}
