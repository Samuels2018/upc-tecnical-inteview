import { describe, expect, it } from 'vitest';
import { ApiCallError, decodeJwtPayload, isAdmin, roleOf } from '@/lib/api';

/** Browser-style base64url encode (no Buffer — mirrors what a real JWT looks like). */
function encodeBase64Url(value: unknown): string {
  const json = JSON.stringify(value);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

describe('decodeJwtPayload', () => {
  it('decodes a valid HS256 JWT payload', () => {
    const payload = encodeBase64Url({
      sub: '11111111-1111-1111-1111-111111111111',
      username: 'admin@prueba.local',
      role: 'admin',
    });
    const token = `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.${payload}.sig`;

    const decoded = decodeJwtPayload(token);

    expect(decoded).not.toBeNull();
    expect(decoded?.username).toBe('admin@prueba.local');
    expect(decoded?.role).toBe('admin');
    expect(isAdmin(decoded)).toBe(true);
  });

  it('returns null for a malformed token', () => {
    expect(decodeJwtPayload('not-a-jwt')).toBeNull();
    expect(decodeJwtPayload('a.b')).toBeNull();
    expect(decodeJwtPayload('')).toBeNull();
  });

  it('returns null when payload claims fail schema validation', () => {
    const payload = encodeBase64Url({ sub: 'x', username: 'y', role: 'superuser' });
    expect(decodeJwtPayload(`h.${payload}.s`)).toBeNull();
  });
});

describe('role helpers', () => {
  it('detects admin and manager roles', () => {
    const admin = { sub: '1', username: 'a@x', role: 'admin' as const };
    const manager = { sub: '2', username: 'm@x', role: 'manager' as const };

    expect(isAdmin(admin)).toBe(true);
    expect(isAdmin(manager)).toBe(false);
    expect(roleOf(manager)).toBe('manager');
    expect(roleOf(null)).toBeNull();
  });
});

describe('ApiCallError', () => {
  it('carries status, message, details and path', () => {
    const error = new ApiCallError(409, 'UPC already exists', { field: 'upcCode' }, '/products');

    expect(error.statusCode).toBe(409);
    expect(error.message).toBe('UPC already exists');
    expect(error.details).toEqual({ field: 'upcCode' });
    expect(error.path).toBe('/products');
    expect(error.name).toBe('ApiCallError');
  });
});
