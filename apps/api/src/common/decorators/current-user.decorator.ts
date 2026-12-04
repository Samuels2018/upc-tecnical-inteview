import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { JwtPayload } from '@upc/contracts';

/**
 * Injects the authenticated user (or one of its fields) into a controller method.
 * The value is placed on the request by AuthGuard after a successful JWT verify.
 */
export const CurrentUser = createParamDecorator(
  (field: keyof JwtPayload | undefined, context: ExecutionContext): JwtPayload | string => {
    const request = context.switchToHttp().getRequest<{ user?: JwtPayload }>();
    const user = request.user;

    if (!user) {
      throw new Error('CurrentUser decorator used without an authenticated request');
    }

    if (field === undefined) {
      return user;
    }

    const value = user[field];

    return typeof value === 'string' ? value : String(value);
  },
);
