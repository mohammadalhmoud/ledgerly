import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AccountType, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { createOrganizationWithDefaults } from './organization-setup';
import { AddMemberDto, CreateOrganizationDto, UpdateMemberDto } from './dto/members.dto';
import { UpdateOrganizationDto } from './dto/update-organization.dto';
import { UpdateSettingsDto } from './dto/update-settings.dto';

@Injectable()
export class OrganizationsService {
  constructor(private readonly prisma: PrismaService) {}

  async listForUser(userId: string) {
    const memberships = await this.prisma.membership.findMany({
      where: { userId },
      include: {
        organization: {
          include: { _count: { select: { memberships: true } } },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    return memberships.map((membership) => ({
      id: membership.id,
      role: membership.role,
      organization: {
        ...membership.organization,
        memberCount: membership.organization._count.memberships,
        _count: undefined,
      },
    }));
  }

  async create(userId: string, dto: CreateOrganizationDto) {
    const organization = await this.prisma.$transaction((tx) =>
      createOrganizationWithDefaults(tx, {
        userId,
        name: dto.name,
        currency: dto.currency,
      }),
    );
    return organization;
  }

  async get(organizationId: string) {
    const organization = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      include: {
        settings: {
          include: {
            defaultArAccount: { select: { id: true, code: true, name: true } },
            defaultApAccount: { select: { id: true, code: true, name: true } },
          },
        },
        _count: { select: { memberships: true, accounts: true, invoices: true, bills: true } },
      },
    });
    if (!organization) throw new NotFoundException('Organization not found');
    return organization;
  }

  async update(organizationId: string, dto: UpdateOrganizationDto) {
    await this.get(organizationId);
    return this.prisma.organization.update({
      where: { id: organizationId },
      data: {
        name: dto.name?.trim(),
        currency: dto.currency?.toUpperCase(),
        fiscalYearStartMonth: dto.fiscalYearStartMonth,
      },
    });
  }

  async getSettings(organizationId: string) {
    const settings = await this.prisma.organizationSettings.findUnique({
      where: { organizationId },
      include: {
        defaultArAccount: { select: { id: true, code: true, name: true, type: true } },
        defaultApAccount: { select: { id: true, code: true, name: true, type: true } },
      },
    });
    if (!settings) throw new NotFoundException('Organization settings not found');
    return settings;
  }

  async updateSettings(organizationId: string, dto: UpdateSettingsDto) {
    await this.getSettings(organizationId);

    if (dto.defaultArAccountId) {
      await this.assertAccountType(organizationId, dto.defaultArAccountId, AccountType.ASSET);
    }
    if (dto.defaultApAccountId) {
      await this.assertAccountType(organizationId, dto.defaultApAccountId, AccountType.LIABILITY);
    }

    return this.prisma.organizationSettings.update({
      where: { organizationId },
      data: {
        ...(dto.defaultArAccountId !== undefined && {
          defaultArAccountId: dto.defaultArAccountId,
        }),
        ...(dto.defaultApAccountId !== undefined && {
          defaultApAccountId: dto.defaultApAccountId,
        }),
      },
      include: {
        defaultArAccount: { select: { id: true, code: true, name: true, type: true } },
        defaultApAccount: { select: { id: true, code: true, name: true, type: true } },
      },
    });
  }

  async listMembers(organizationId: string) {
    return this.prisma.membership.findMany({
      where: { organizationId },
      include: { user: { select: { id: true, name: true, email: true } } },
      orderBy: [{ role: 'asc' }, { createdAt: 'asc' }],
    });
  }

  async addMember(organizationId: string, requesterRole: Role, dto: AddMemberDto) {
    if (dto.role === Role.OWNER && requesterRole !== Role.OWNER) {
      throw new ForbiddenException('Only an owner can add another owner');
    }

    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) {
      throw new NotFoundException(
        'No Ledgerly account uses that email yet. Ask your teammate to sign up first.',
      );
    }

    const existing = await this.prisma.membership.findUnique({
      where: {
        userId_organizationId: { userId: user.id, organizationId },
      },
    });
    if (existing) throw new ConflictException('This person is already a member');

    return this.prisma.membership.create({
      data: { organizationId, userId: user.id, role: dto.role },
      include: { user: { select: { id: true, name: true, email: true } } },
    });
  }

  async updateMember(
    organizationId: string,
    requesterRole: Role,
    membershipId: string,
    dto: UpdateMemberDto,
  ) {
    const member = await this.getMember(organizationId, membershipId);

    if (member.role === Role.OWNER && requesterRole !== Role.OWNER) {
      throw new ForbiddenException('Only an owner can change an owner role');
    }
    if (dto.role === Role.OWNER && requesterRole !== Role.OWNER) {
      throw new ForbiddenException('Only an owner can promote someone to owner');
    }
    if (member.role === Role.OWNER && dto.role !== Role.OWNER) {
      await this.assertNotLastOwner(organizationId);
    }

    return this.prisma.membership.update({
      where: { id: membershipId },
      data: { role: dto.role },
      include: { user: { select: { id: true, name: true, email: true } } },
    });
  }

  async removeMember(organizationId: string, requesterRole: Role, membershipId: string) {
    const member = await this.getMember(organizationId, membershipId);

    if (member.role === Role.OWNER) {
      if (requesterRole !== Role.OWNER) {
        throw new ForbiddenException('Only an owner can remove an owner');
      }
      await this.assertNotLastOwner(organizationId);
    }

    await this.prisma.membership.delete({ where: { id: membershipId } });
    return { removed: true };
  }

  private async getMember(organizationId: string, membershipId: string) {
    const member = await this.prisma.membership.findFirst({
      where: { id: membershipId, organizationId },
    });
    if (!member) throw new NotFoundException('Member not found');
    return member;
  }

  private async assertNotLastOwner(organizationId: string) {
    const owners = await this.prisma.membership.count({
      where: { organizationId, role: Role.OWNER },
    });
    if (owners <= 1) {
      throw new BadRequestException('An organization must keep at least one owner');
    }
  }

  private async assertAccountType(organizationId: string, accountId: string, type: AccountType) {
    const account = await this.prisma.account.findFirst({
      where: { id: accountId, organizationId, isActive: true },
    });
    if (!account) throw new BadRequestException('Account not found or inactive');
    if (account.type !== type) {
      throw new BadRequestException(`That account must be of type ${type}`);
    }
  }
}
