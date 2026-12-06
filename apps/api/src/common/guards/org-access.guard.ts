import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { RequestMembership } from '../types';

/**
 * Resolves the organization in the route (`:orgId`) and attaches the caller's
 * membership to the request. Runs for every route that contains `:orgId`.
 */
@Injectable()
export class OrgAccessGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const organizationId: string | undefined = request.params?.orgId;
    if (!organizationId) return true;
    if (!request.user) throw new UnauthorizedException();

    const membership = await this.prisma.membership.findUnique({
      where: {
        userId_organizationId: {
          userId: request.user.userId,
          organizationId,
        },
      },
      include: {
        organization: {
          select: {
            id: true,
            name: true,
            currency: true,
            fiscalYearStartMonth: true,
          },
        },
      },
    });

    if (!membership) {
      throw new ForbiddenException('You do not have access to this organization');
    }

    request.membership = membership as RequestMembership;
    return true;
  }
}
