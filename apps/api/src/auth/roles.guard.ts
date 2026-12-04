import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { JwtPayload } from '@upc/contracts';
import type { Request } from 'express';
import { IS_PUBLIC_KEY } from '../common/decorators/public.decorator';
import { ROLES_KEY } from '../common/decorators/roles.decorator';
import type { UserRole } from '../users/user.entity';

interface RequestWithUser extends Request {
  user?: JwtPayload;
}

/**
 * Role matrix:
 * - `admin` may execute every authenticated route (CRUD).
 * - `manager` may only read (`GET`/`HEAD`); any mutation returns 403.
 *
 * Public routes (login, `/`, `/load`) are skipped entirely.
 * Routes can tighten the rule with `@Roles('admin')` (used by product writes).
 * A missing decorator falls back to the method-based default above.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const user = request.user;

    if (!user) {
      // AuthGuard always runs first; without a user the request is not authenticated.
      throw new ForbiddenException('Not authenticated');
    }

    const required = this.reflector.getAllAndOverride<UserRole[] | undefined>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    const allowed: UserRole[] =
      required && required.length > 0 ? required : this.defaultAllowedRoles(request.method);

    if (!allowed.includes(user.role)) {
      throw new ForbiddenException(
        `Role ${user.role} is not allowed for this operation (required: ${allowed.join(' or ')})`,
      );
    }

    return true;
  }

  private defaultAllowedRoles(method: string): UserRole[] {
    return method === 'GET' || method === 'HEAD' || method === 'OPTIONS'
      ? ['admin', 'manager']
      : ['admin'];
  }
}
