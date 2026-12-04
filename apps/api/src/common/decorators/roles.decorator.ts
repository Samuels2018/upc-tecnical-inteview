import { SetMetadata } from '@nestjs/common';
import type { UserRole } from '../../users/user.entity';

/** Roles required to execute a route. Missing decorator means any authenticated user. */
export const ROLES_KEY = 'roles';

export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);
