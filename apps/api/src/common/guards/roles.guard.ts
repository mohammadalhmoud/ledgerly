import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '@prisma/client';
import { ROLES_KEY } from '../decorators/metadata.decorators';
import { RequestMembership } from '../types';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<Role[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!requiredRoles?.length) return true;

    const request = context.switchToHttp().getRequest();
    const membership: RequestMembership | undefined = request.membership;
    if (!membership) throw new ForbiddenException('Organization context is required');
    if (!requiredRoles.includes(membership.role)) {
      throw new ForbiddenException('You do not have permission to perform this action');
    }
    return true;
  }
}
