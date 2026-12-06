import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AccountType, EntryStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CreateAccountDto, UpdateAccountDto } from './dto/account.dto';
import { ListAccountsQuery } from './dto/list-accounts.query';

@Injectable()
export class AccountsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(organizationId: string, query: ListAccountsQuery) {
    const accounts = await this.prisma.account.findMany({
      where: {
        organizationId,
        ...(query.type && { type: query.type }),
        ...(query.search && {
          OR: [
            { name: { contains: query.search, mode: 'insensitive' } },
            { code: { contains: query.search, mode: 'insensitive' } },
          ],
        }),
      },
      orderBy: { code: 'asc' },
    });

    const sums = await this.prisma.journalLine.groupBy({
      by: ['accountId'],
      where: {
        account: { organizationId },
        journalEntry: { status: EntryStatus.POSTED },
      },
      _sum: { debit: true, credit: true },
    });

    const sumByAccount = new Map(sums.map((row) => [row.accountId, row._sum]));

    return accounts.map((account) => {
      const totals = sumByAccount.get(account.id);
      const debit = totals?.debit ?? new Prisma.Decimal(0);
      const credit = totals?.credit ?? new Prisma.Decimal(0);
      const debitNormal =
        account.type === AccountType.ASSET || account.type === AccountType.EXPENSE;
      const balance = debitNormal ? debit.minus(credit) : credit.minus(debit);
      return { ...account, balance: balance.toFixed(2) };
    });
  }

  async get(organizationId: string, accountId: string) {
    const account = await this.prisma.account.findFirst({
      where: { id: accountId, organizationId },
    });
    if (!account) throw new NotFoundException('Account not found');
    return account;
  }

  async create(organizationId: string, dto: CreateAccountDto, actorId?: string) {
    const code = dto.code.trim();
    await this.assertCodeAvailable(organizationId, code);

    if (dto.isCashAccount && dto.type !== AccountType.ASSET) {
      throw new BadRequestException('Only asset accounts can be marked as cash accounts');
    }

    return this.prisma.$transaction(async (tx) => {
      const account = await tx.account.create({
        data: {
          organizationId,
          code,
          name: dto.name.trim(),
          type: dto.type,
          description: dto.description?.trim(),
          isCashAccount: dto.isCashAccount ?? false,
          isActive: dto.isActive ?? true,
        },
      });
      await this.audit.record(
        {
          organizationId,
          actorId,
          action: 'account.created',
          entityType: 'ACCOUNT',
          entityId: account.id,
          summary: `Created account ${account.code} · ${account.name}`,
          metadata: { code: account.code, name: account.name, type: account.type },
        },
        tx,
      );
      return account;
    });
  }

  async update(organizationId: string, accountId: string, dto: UpdateAccountDto, actorId?: string) {
    const account = await this.get(organizationId, accountId);

    if (dto.code && dto.code.trim() !== account.code) {
      await this.assertCodeAvailable(organizationId, dto.code.trim());
    }
    if (dto.isCashAccount && account.type !== AccountType.ASSET) {
      throw new BadRequestException('Only asset accounts can be marked as cash accounts');
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.account.update({
        where: { id: accountId },
        data: {
          code: dto.code?.trim(),
          name: dto.name?.trim(),
          description: dto.description === undefined ? undefined : dto.description?.trim() || null,
          isCashAccount: dto.isCashAccount,
          isActive: dto.isActive,
        },
      });
      await this.audit.record(
        {
          organizationId,
          actorId,
          action: 'account.updated',
          entityType: 'ACCOUNT',
          entityId: accountId,
          summary: `Updated account ${updated.code} · ${updated.name}`,
          metadata: {
            before: { code: account.code, name: account.name },
            after: { code: updated.code, name: updated.name },
          },
        },
        tx,
      );
      return updated;
    });
  }

  async remove(organizationId: string, accountId: string, actorId?: string) {
    const account = await this.get(organizationId, accountId);

    const [lines, invoiceLines, billLines, payments, arSettings, apSettings] = await Promise.all([
      this.prisma.journalLine.count({ where: { accountId } }),
      this.prisma.invoiceLine.count({ where: { accountId } }),
      this.prisma.billLine.count({ where: { accountId } }),
      this.prisma.payment.count({ where: { accountId } }),
      this.prisma.organizationSettings.count({ where: { defaultArAccountId: accountId } }),
      this.prisma.organizationSettings.count({ where: { defaultApAccountId: accountId } }),
    ]);

    if (lines + invoiceLines + billLines + payments + arSettings + apSettings > 0) {
      throw new BadRequestException(
        'This account is in use. Deactivate it instead of deleting it.',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.account.delete({ where: { id: accountId } });
      await this.audit.record(
        {
          organizationId,
          actorId,
          action: 'account.deleted',
          entityType: 'ACCOUNT',
          entityId: accountId,
          summary: `Deleted account ${account.code} · ${account.name}`,
          metadata: { code: account.code, name: account.name, type: account.type },
        },
        tx,
      );
      return { removed: true };
    });
  }

  private async assertCodeAvailable(organizationId: string, code: string) {
    const existing = await this.prisma.account.findUnique({
      where: { organizationId_code: { organizationId, code } },
    });
    if (existing) {
      throw new ConflictException(`Account code ${code} is already in use`);
    }
  }
}
