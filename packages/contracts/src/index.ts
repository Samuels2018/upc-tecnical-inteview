import { z } from 'zod';

/**
 * Contracts shared between the API (NestJS) and the frontend (Next.js).
 *
 * This package is the single source of truth for validation: both sides use the
 * same schemas, so a contract change propagates automatically and cannot be
 * forgotten on either end.
 */

export const ROLE_VALUES = ['admin', 'manager'] as const;
export const roleSchema = z.enum(ROLE_VALUES);
export type Role = z.infer<typeof roleSchema>;

const ISO_UTC_DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;

/** UTC ISO 8601 date as required by the brief (e.g. 2026-01-15T14:30:00Z). */
export const isoDateTimeSchema = z
  .string()
  .trim()
  .regex(ISO_UTC_DATE_TIME, 'La fecha debe tener formato UTC ISO 8601 (YYYY-MM-DDTHH:mm:ssZ)')
  .refine((value) => !Number.isNaN(Date.parse(value)), 'La fecha no es válida');

export const upcCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{12}$/, 'El UpcCode debe tener exactamente 12 dígitos');

const categoryCodeSchema = z
  .string()
  .trim()
  .min(1, 'El CategoryCode es obligatorio')
  .max(8, 'El CategoryCode no puede superar 8 caracteres')
  .regex(/^[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*$/, 'El CategoryCode tiene un formato inválido')
  .transform((value) => value.toUpperCase());

const subCategoryCodeSchema = z
  .string()
  .trim()
  .min(1, 'El SubCategoryCode es obligatorio')
  .max(16, 'El SubCategoryCode no puede superar 16 caracteres')
  .regex(/^[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*$/, 'El SubCategoryCode tiene un formato inválido')
  .transform((value) => value.toUpperCase());

const auditUserSchema = z
  .string()
  .trim()
  .min(1, 'El usuario de auditoría es obligatorio')
  .max(120, 'El usuario de auditoría no puede superar 120 caracteres');

export const productWriteSchema = z.object({
  upcCode: upcCodeSchema,
  upcDescription: z
    .string()
    .trim()
    .min(1, 'La UpcDescription es obligatoria')
    .max(255, 'La UpcDescription no puede superar 255 caracteres'),
  categoryCode: categoryCodeSchema,
  subCategoryCode: subCategoryCodeSchema,
  dateAdded: isoDateTimeSchema,
  updatedDate: isoDateTimeSchema,
  addedBy: auditUserSchema,
  modifiedBy: auditUserSchema,
});

export type ProductWriteInput = z.input<typeof productWriteSchema>;
export type ProductWrite = z.output<typeof productWriteSchema>;

export const createProductSchema = productWriteSchema.extend({
  token: z.string().min(1, 'El token es obligatorio'),
});
export type CreateProductInput = z.input<typeof createProductSchema>;

export const updateProductSchema = productWriteSchema.extend({
  token: z.string().min(1, 'El token es obligatorio'),
});
export type UpdateProductInput = z.input<typeof updateProductSchema>;

export const patchProductSchema = productWriteSchema.partial().extend({
  token: z.string().min(1, 'El token es obligatorio'),
});
export type PatchProductInput = z.input<typeof patchProductSchema>;

export const productSchema = z.object({
  id: z.string().uuid(),
  upcCode: upcCodeSchema,
  upcDescription: z.string(),
  categoryCode: z.string(),
  subCategoryCode: z.string(),
  dateAdded: isoDateTimeSchema,
  updatedDate: isoDateTimeSchema,
  addedBy: z.string(),
  modifiedBy: z.string(),
});
export type Product = z.infer<typeof productSchema>;

export const productListSchema = z.array(productSchema);
export type ProductList = z.infer<typeof productListSchema>;

export const subCategorySchema = z.object({
  code: z.string(),
  categoryCode: z.string(),
});
export type SubCategory = z.infer<typeof subCategorySchema>;

export const categorySchema = z.object({
  code: z.string(),
  subCategories: z.array(subCategorySchema),
});
export type Category = z.infer<typeof categorySchema>;

export const categoryListSchema = z.array(categorySchema);
export type CategoryList = z.infer<typeof categoryListSchema>;

export const loginQuerySchema = z.object({
  username: z.string().trim().min(1, 'El usuario es obligatorio'),
  password: z.string().min(1, 'La contraseña es obligatoria'),
});
export type LoginQuery = z.infer<typeof loginQuerySchema>;

export const loginResponseSchema = z.object({
  accessToken: z.string().min(1),
});
export type LoginResponse = z.infer<typeof loginResponseSchema>;

export const jwtPayloadSchema = z
  .object({
    sub: z.string().min(1),
    username: z.string().min(1),
    role: roleSchema,
  })
  .passthrough();
export type JwtPayload = z.infer<typeof jwtPayloadSchema>;

export const loadWarningSchema = z.object({
  row: z.number().int().nonnegative(),
  code: z.string(),
  message: z.string(),
});
export type LoadWarning = z.infer<typeof loadWarningSchema>;

export const loadSummarySchema = z.object({
  categories: z.object({ created: z.number().int(), existing: z.number().int() }),
  subCategories: z.object({ created: z.number().int(), existing: z.number().int() }),
  products: z.object({
    processed: z.number().int(),
    created: z.number().int(),
    updated: z.number().int(),
    unchanged: z.number().int(),
  }),
  users: z.object({ created: z.number().int(), updated: z.number().int() }),
  warnings: z.array(loadWarningSchema),
});
export type LoadSummary = z.infer<typeof loadSummarySchema>;

export const apiErrorSchema = z.object({
  statusCode: z.number().int(),
  message: z.string(),
  error: z.string().optional(),
  details: z.unknown().optional(),
  timestamp: z.string(),
  path: z.string(),
});
export type ApiError = z.infer<typeof apiErrorSchema>;

export const healthResponseSchema = z.object({
  status: z.enum(['ok', 'error']),
  info: z.record(z.string(), z.object({ status: z.string() })),
  error: z.record(z.string(), z.object({ status: z.string(), message: z.string().optional() })),
  details: z.record(z.string(), z.object({ status: z.string(), message: z.string().optional() })),
});
export type HealthResponse = z.infer<typeof healthResponseSchema>;
