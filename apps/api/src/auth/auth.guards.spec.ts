import type { ExecutionContext } from '@nestjs/common';
import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from '../common/decorators/public.decorator';
import { ROLES_KEY } from '../common/decorators/roles.decorator';
import { AuthGuard } from './auth.guard';
import type { AuthService } from './auth.service';
import { RolesGuard } from './roles.guard';

jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
}));

function makeContext(options: {
  method: string;
  headers?: Record<string, string | undefined>;
  body?: Record<string, unknown>;
  user?: { sub: string; username: string; role: 'admin' | 'manager' };
}): ExecutionContext {
  const request = {
    method: options.method,
    headers: options.headers ?? {},
    body: options.body,
    user: options.user,
    url: '/test',
  };

  return {
    switchToHttp: () => ({
      getRequest: () => request,
      getResponse: () => ({ status: jest.fn(), json: jest.fn() }),
    }),
    getHandler: () => ({}),
    getClass: () => ({}),
  } as unknown as ExecutionContext;
}

describe('AuthGuard', () => {
  const secret = 'test-secret';
  let auth: jest.Mocked<Pick<AuthService, 'verify'>>;
  let guard: AuthGuard;
  let reflector: jest.Mocked<Pick<Reflector, 'getAllAndOverride'>>;

  beforeEach(() => {
    reflector = { getAllAndOverride: jest.fn() } as unknown as typeof reflector;
    auth = {
      verify: jest.fn((token: string, headerSecret: string) => {
        if (token !== 'valid' || headerSecret !== secret) {
          throw new UnauthorizedException('Invalid token or signed with a different secret');
        }
        return { sub: 'u1', username: 'admin@prueba.local', role: 'admin' as const };
      }),
    } as unknown as typeof auth;

    guard = new AuthGuard(reflector as unknown as Reflector, auth as unknown as AuthService);
  });

  it('skips authentication on public routes', () => {
    reflector.getAllAndOverride.mockReturnValue(true);

    expect(guard.canActivate(makeContext({ method: 'POST' }))).toBe(true);
    expect(auth.verify).not.toHaveBeenCalled();
  });

  it('accepts Bearer token on GET', () => {
    reflector.getAllAndOverride.mockReturnValue(false);

    expect(
      guard.canActivate(
        makeContext({
          method: 'GET',
          headers: { authorization: `Bearer ${'valid'}`, 'x-jwt-secret': secret },
        }),
      ),
    ).toBe(true);
  });

  it('requires X-Jwt-Secret', () => {
    reflector.getAllAndOverride.mockReturnValue(false);

    expect(() =>
      guard.canActivate(makeContext({ method: 'GET', headers: { authorization: 'Bearer valid' } })),
    ).toThrow('Missing X-Jwt-Secret header');
  });

  it('rejects GET without token', () => {
    reflector.getAllAndOverride.mockReturnValue(false);

    expect(() =>
      guard.canActivate(makeContext({ method: 'GET', headers: { 'x-jwt-secret': secret } })),
    ).toThrow('Missing token: use Authorization: Bearer <token>');
  });

  it('rejects mutation without body token', () => {
    reflector.getAllAndOverride.mockReturnValue(false);

    expect(() =>
      guard.canActivate(
        makeContext({ method: 'POST', headers: { 'x-jwt-secret': secret }, body: {} }),
      ),
    ).toThrow('Missing token: include the token field in the request body');
  });

  it('accepts mutation with body token', () => {
    reflector.getAllAndOverride.mockReturnValue(false);

    expect(
      guard.canActivate(
        makeContext({
          method: 'POST',
          headers: { 'x-jwt-secret': secret },
          body: { token: 'valid', upcCode: '123' },
        }),
      ),
    ).toBe(true);
  });

  it('rejects invalid token', () => {
    reflector.getAllAndOverride.mockReturnValue(false);

    expect(() =>
      guard.canActivate(
        makeContext({
          method: 'GET',
          headers: { authorization: 'Bearer bad', 'x-jwt-secret': secret },
        }),
      ),
    ).toThrow(UnauthorizedException);
  });
});

describe('RolesGuard', () => {
  let guard: RolesGuard;
  let reflector: jest.Mocked<Pick<Reflector, 'getAllAndOverride'>>;

  beforeEach(() => {
    reflector = { getAllAndOverride: jest.fn() } as unknown as typeof reflector;
    guard = new RolesGuard(reflector as unknown as Reflector);
  });

  it('allows manager on GET', () => {
    reflector.getAllAndOverride.mockImplementation((key: unknown) =>
      key === IS_PUBLIC_KEY ? false : undefined,
    );

    expect(
      guard.canActivate(
        makeContext({
          method: 'GET',
          user: { sub: 'u1', username: 'manager@x', role: 'manager' },
        }),
      ),
    ).toBe(true);
  });

  it('forbids manager on POST', () => {
    reflector.getAllAndOverride.mockImplementation((key: unknown) =>
      key === IS_PUBLIC_KEY ? false : undefined,
    );

    expect(() =>
      guard.canActivate(
        makeContext({
          method: 'POST',
          user: { sub: 'u1', username: 'manager@x', role: 'manager' },
        }),
      ),
    ).toThrow(ForbiddenException);
  });

  it('allows admin on POST', () => {
    reflector.getAllAndOverride.mockImplementation((key: unknown) =>
      key === IS_PUBLIC_KEY ? false : undefined,
    );

    expect(
      guard.canActivate(
        makeContext({
          method: 'POST',
          user: { sub: 'u1', username: 'admin@x', role: 'admin' },
        }),
      ),
    ).toBe(true);
  });

  it('forbids manager even on GET when @Roles(admin) is present', () => {
    reflector.getAllAndOverride.mockImplementation((key: unknown) =>
      key === IS_PUBLIC_KEY ? false : ['admin'],
    );

    expect(() =>
      guard.canActivate(
        makeContext({
          method: 'GET',
          user: { sub: 'u1', username: 'manager@x', role: 'manager' },
        }),
      ),
    ).toThrow(ForbiddenException);
  });

  it('skips role checks on public routes', () => {
    reflector.getAllAndOverride.mockImplementation((key: unknown) =>
      key === IS_PUBLIC_KEY ? true : undefined,
    );

    expect(guard.canActivate(makeContext({ method: 'POST', user: undefined }))).toBe(true);
  });

  it('throws when there is no authenticated user', () => {
    reflector.getAllAndOverride.mockImplementation((key: unknown) =>
      key === IS_PUBLIC_KEY ? false : undefined,
    );

    expect(() => guard.canActivate(makeContext({ method: 'GET' }))).toThrow('Not authenticated');
  });
});

describe('decorator keys', () => {
  it('exposes stable metadata keys', () => {
    expect(IS_PUBLIC_KEY).toBe('isPublic');
    expect(ROLES_KEY).toBe('roles');
  });
});
