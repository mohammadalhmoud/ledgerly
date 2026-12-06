import { SetMetadata } from '@nestjs/common';
import { Role } from '@prisma/client';

export const IS_PUBLIC_KEY = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

export const ROLES_KEY = 'roles';
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);

/** Roles allowed to create or modify accounting data. */
export const WRITE_ROLES = [Role.OWNER, Role.ADMIN, Role.ACCOUNTANT] as const;
export const ADMIN_ROLES = [Role.OWNER, Role.ADMIN] as const;
