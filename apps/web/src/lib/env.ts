import { z } from 'zod';

/**
 * Frontend public environment validation.
 *
 * Next.js inlines `process.env.NEXT_PUBLIC_*` at build time, so references must
 * be static (not `process.env[variable]`).
 */
const webEnvSchema = z.object({
  NEXT_PUBLIC_API_URL: z
    .string()
    .trim()
    .regex(/^https?:\/\//, 'NEXT_PUBLIC_API_URL must be an http(s) URL')
    .default('http://localhost:3000'),
  NEXT_PUBLIC_JWT_SECRET: z
    .string()
    .min(1, 'NEXT_PUBLIC_JWT_SECRET is required (the API receives it as X-Jwt-Secret)'),
});

export type WebEnv = z.infer<typeof webEnvSchema>;

function readEnv(): WebEnv {
  const parsed = webEnvSchema.safeParse({
    NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL,
    NEXT_PUBLIC_JWT_SECRET: process.env.NEXT_PUBLIC_JWT_SECRET,
  });

  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid frontend configuration: ${details}`);
  }

  return parsed.data;
}

export const env = readEnv();
