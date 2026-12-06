import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AccountType, EntryStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateAccountDto, UpdateAccountDto } from './dto/account.dto';
import { ListAccountsQuery } from './dto/list-accounts.query';

@Injectable()
export class AccountsService {
  constructor(private readonly prisma: PrismaService) {}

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

  async create(organizationId: string, dto: CreateAccountDto) {
    const code = dto.code.trim();
    await this.assertCodeAvailable(organizationId, code);

    if (dto.isCashAccount && dto.type !== AccountType.ASSET) {
      throw new BadRequestException('Only asset accounts can be marked as cash accounts');
    }

    return this.prisma.account.create({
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
  }

  async update(organizationId: string, accountId: string, dto: UpdateAccountDto) {
    const account = await this.get(organizationId, accountId);

    if (dto.code && dto.code.trim() !== account.code) {
      await this.assertCodeAvailable(organizationId, dto.code.trim());
    }
    if (dto.isCashAccount && account.type !== AccountType.ASSET) {
      throw new BadRequestException('Only asset accounts can be marked as cash accounts');
    }

    return this.prisma.account.update({
      where: { id: accountId },
      data: {
        code: dto.code?.trim(),
        name: dto.name?.trim(),
        description: dto.description === undefined ? undefined : dto.description?.trim() || null,
        isCashAccount: dto.isCashAccount,
        isActive: dto.isActive,
      },
    });
  }

  async remove(organizationId: string, accountId: string) {
    await this.get(organizationId, accountId);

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

    await this.prisma.account.delete({ where: { id: accountId } });
    return { removed: true };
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
