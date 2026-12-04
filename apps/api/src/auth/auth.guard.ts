import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { JwtPayload } from '@upc/contracts';
import type { Request } from 'express';
import { IS_PUBLIC_KEY } from '../common/decorators/public.decorator';
import { AuthService } from './auth.service';

const READ_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

interface AuthenticatedRequest extends Request {
  user?: JwtPayload;
}

/**
 * Global authentication guard.
 *
 * - Public routes (login, `/`, `/load`) are skipped via `@Public()`.
 * - Reads (`GET`/`HEAD`) take the token from `Authorization: Bearer <jwt>`.
 * - Mutations (`POST`/`PUT`/`PATCH`/`DELETE`) take the token from `body.token`.
 * - The HS256 secret is always read from the `X-Jwt-Secret` header.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly auth: AuthService,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const secret = this.readSecret(request);
    const token = this.readToken(request);

    if (!token) {
      throw new UnauthorizedException(
        READ_METHODS.has(request.method)
          ? 'Missing token: use Authorization: Bearer <token>'
          : 'Missing token: include the token field in the request body',
      );
    }

    request.user = this.auth.verify(token, secret);

    return true;
  }

  private readSecret(request: Request): string {
    const header = request.headers['x-jwt-secret'];
    const secret = Array.isArray(header) ? header[0] : header;

    if (!secret) {
      throw new UnauthorizedException('Missing X-Jwt-Secret header');
    }

    return secret;
  }

  private readToken(request: AuthenticatedRequest): string | undefined {
    const body = request.body as { token?: unknown } | undefined;
    const bodyToken =
      typeof body?.token === 'string' && body.token.length > 0 ? body.token : undefined;

    if (READ_METHODS.has(request.method)) {
      const authorization = request.headers.authorization;

      if (authorization?.startsWith('Bearer ')) {
        return authorization.slice('Bearer '.length).trim();
      }

      // Brief: GET /products/:id/delete is a delete; also accept body.token.
      return bodyToken;
    }

    return bodyToken;
  }
}
