/**
 * Centralized API client for the UPC catalog frontend.
 *
 * Responsibilities:
 * - Always send `X-Jwt-Secret` (brief requirement).
 * - Reads use `Authorization: Bearer`; mutations send `token` in the JSON body.
 * - Map HTTP errors to a typed `ApiCallError` so the UI can show the real
 *   technical message from the shared `apiError` contract.
 * - On 401 the session layer clears the stored token (handled by the caller
 *   via `onUnauthorized`).
 */
import type { ApiError, JwtPayload, Product, Role } from '@upc/contracts';
import { jwtPayloadSchema } from '@upc/contracts';
import { env } from './env';

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface RequestOptions {
  method?: HttpMethod;
  /** Mutations: token is placed in the body (brief requirement). */
  token?: string;
  /** Reads: Bearer token. */
  bearer?: string;
  query?: Record<string, string | number | undefined>;
  body?: unknown;
  signal?: AbortSignal;
}

export class ApiCallError extends Error {
  readonly statusCode: number;
  readonly details: unknown;
  readonly path: string;

  constructor(statusCode: number, message: string, details: unknown, path: string) {
    super(message);
    this.name = 'ApiCallError';
    this.statusCode = statusCode;
    this.details = details;
    this.path = path;
  }
}

const READ_METHODS: ReadonlySet<HttpMethod> = new Set(['GET']);

function buildUrl(path: string, query?: RequestOptions['query']): string {
  const url = new URL(path, env.NEXT_PUBLIC_API_URL);

  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== '') {
        url.searchParams.set(key, String(value));
      }
    }
  }

  return url.toString();
}

async function parseError(response: Response, path: string): Promise<ApiCallError> {
  let payload: ApiError | undefined;

  try {
    const text = await response.text();
    payload = text ? (JSON.parse(text) as ApiError) : undefined;
  } catch {
    payload = undefined;
  }

  const message =
    payload?.message ??
    (response.status === 401
      ? 'Authentication failed'
      : response.status === 403
        ? 'Forbidden'
        : `Request failed with status ${response.status}`);

  return new ApiCallError(response.status, message, payload?.details, payload?.path ?? path);
}

export async function apiFetch<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const method = options.method ?? 'GET';
  const isRead = READ_METHODS.has(method);
  const headers = new Headers({ 'X-Jwt-Secret': env.NEXT_PUBLIC_JWT_SECRET });

  const init: RequestInit = {
    method,
    headers,
    signal: options.signal,
  };

  if (isRead && options.bearer) {
    headers.set('Authorization', `Bearer ${options.bearer}`);
  }

  if (!isRead || options.body !== undefined) {
    const body: Record<string, unknown> =
      options.body && typeof options.body === 'object'
        ? { ...(options.body as Record<string, unknown>) }
        : {};

    if (!isRead && options.token) {
      body.token = options.token;
    }

    if (Object.keys(body).length > 0 || !isRead) {
      headers.set('Content-Type', 'application/json');
      init.body = JSON.stringify(body);
    }
  }

  const url = buildUrl(path, options.query);
  const response = await fetch(url, init);

  if (!response.ok) {
    throw await parseError(response, path);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const text = await response.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

// ── Typed endpoints ──────────────────────────────────────────────────────────

export function login(username: string, password: string): Promise<{ accessToken: string }> {
  return apiFetch('/auth/login', {
    query: { username, password },
  });
}

export function fetchProducts(
  bearer: string,
  query?: { limit?: number; offset?: number; categoryCode?: string; search?: string },
): Promise<Product[]> {
  return apiFetch('/products', { bearer, query });
}

export function fetchProduct(bearer: string, id: string): Promise<Product> {
  return apiFetch(`/products/${id}`, { bearer });
}

export function createProduct(token: string, body: Omit<Product, 'id'>): Promise<Product> {
  return apiFetch('/products', { method: 'POST', token, body });
}

export function updateProduct(
  token: string,
  id: string,
  body: Omit<Product, 'id'>,
): Promise<Product> {
  return apiFetch(`/products/${id}`, { method: 'PUT', token, body });
}

export function patchProduct(
  token: string,
  id: string,
  body: Partial<Omit<Product, 'id'>>,
): Promise<Product> {
  return apiFetch(`/products/${id}`, { method: 'PATCH', token, body });
}

export function deleteProduct(token: string, id: string): Promise<{ id: string; deleted: true }> {
  return apiFetch(`/products/${id}`, { method: 'DELETE', token });
}

export function fetchCategories(
  bearer: string,
): Promise<Array<{ code: string; subCategories: Array<{ code: string; categoryCode: string }> }>> {
  return apiFetch('/categories', { bearer });
}

export function fetchSubCategories(
  bearer: string,
  categoryCode: string,
): Promise<Array<{ code: string; categoryCode: string }>> {
  return apiFetch(`/categories/${encodeURIComponent(categoryCode)}/subcategories`, { bearer });
}

export function fetchHealth(): Promise<{
  status: 'ok' | 'error';
  info: Record<string, { status: string }>;
  error: Record<string, { status: string; message?: string }>;
  details: Record<string, { status: string; message?: string }>;
}> {
  return apiFetch('/health');
}

/**
 * Decode the JWT payload without verifying (verification happens on the API).
 * Browser-safe: no `Buffer` (unavailable in the Next.js client bundle).
 */
export function decodeJwtPayload(token: string): JwtPayload | null {
  try {
    const part = token.split('.')[1];
    if (!part) return null;

    const base64 = part.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (ch) => ch.charCodeAt(0));
    const json = new TextDecoder().decode(bytes);

    return jwtPayloadSchema.safeParse(JSON.parse(json)).success
      ? (JSON.parse(json) as JwtPayload)
      : null;
  } catch {
    return null;
  }
}

export function roleOf(payload: JwtPayload | null): Role | null {
  return payload?.role ?? null;
}

export function isAdmin(payload: JwtPayload | null): boolean {
  return roleOf(payload) === 'admin';
}
