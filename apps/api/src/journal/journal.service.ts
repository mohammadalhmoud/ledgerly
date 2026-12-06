import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { EntryStatus, JournalSource, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { nextNumber, toDateOnly } from '../common/utils';
import { CreateJournalEntryDto, JournalLineDto } from './dto/journal.dto';
import { ListJournalQuery } from './dto/list-journal.query';

const ENTRY_INCLUDE = {
  lines: {
    include: { account: { select: { id: true, code: true, name: true, type: true } } },
    orderBy: { debit: 'desc' as const },
  },
  createdBy: { select: { id: true, name: true } },
  invoice: { select: { id: true, number: true } },
  bill: { select: { id: true, number: true } },
  payment: { select: { id: true, number: true } },
};

@Injectable()
export class JournalService {
  constructor(private readonly prisma: PrismaService) {}

  async list(organizationId: string, query: ListJournalQuery) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const where: Prisma.JournalEntryWhereInput = {
      organizationId,
      ...(query.status && { status: query.status }),
      ...((query.from || query.to) && {
        date: {
          ...(query.from && { gte: toDateOnly(query.from) }),
          ...(query.to && { lte: toDateOnly(query.to) }),
        },
      }),
      ...(query.search && {
        OR: [
          { memo: { contains: query.search, mode: 'insensitive' } },
          { reference: { contains: query.search, mode: 'insensitive' } },
        ],
      }),
    };

    const [total, entries] = await Promise.all([
      this.prisma.journalEntry.count({ where }),
      this.prisma.journalEntry.findMany({
        where,
        include: ENTRY_INCLUDE,
        orderBy: [{ date: 'desc' }, { number: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    return {
      data: entries.map((entry) => this.withTotal(entry)),
      meta: {
        page,
        pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      },
    };
  }

  async get(organizationId: string, entryId: string) {
    const entry = await this.prisma.journalEntry.findFirst({
      where: { id: entryId, organizationId },
      include: ENTRY_INCLUDE,
    });
    if (!entry) throw new NotFoundException('Journal entry not found');
    return this.withTotal(entry);
  }

  async create(organizationId: string, dto: CreateJournalEntryDto, userId: string) {
    const lines = await this.prepareLines(organizationId, dto.lines);

    return this.prisma.$transaction(async (tx) => {
      const number = await nextNumber(tx, organizationId, 'journal');
      const entry = await tx.journalEntry.create({
        data: {
          organizationId,
          number,
          date: toDateOnly(dto.date),
          memo: dto.memo?.trim(),
          reference: dto.reference?.trim(),
          source: JournalSource.MANUAL,
          createdById: userId,
          lines: { create: lines },
        },
        include: ENTRY_INCLUDE,
      });
      return this.withTotal(entry);
    });
  }

  async update(organizationId: string, entryId: string, dto: CreateJournalEntryDto) {
    const entry = await this.get(organizationId, entryId);
    if (entry.status !== EntryStatus.DRAFT) {
      throw new BadRequestException('Only draft entries can be edited');
    }

    const lines = await this.prepareLines(organizationId, dto.lines);

    return this.prisma.$transaction(async (tx) => {
      await tx.journalLine.deleteMany({ where: { journalEntryId: entryId } });
      const updated = await tx.journalEntry.update({
        where: { id: entryId },
        data: {
          date: toDateOnly(dto.date),
          memo: dto.memo?.trim(),
          reference: dto.reference?.trim(),
          lines: { create: lines },
        },
        include: ENTRY_INCLUDE,
      });
      return this.withTotal(updated);
    });
  }

  async post(organizationId: string, entryId: string) {
    const entry = await this.get(organizationId, entryId);
    if (entry.status === EntryStatus.POSTED) {
      throw new BadRequestException('This entry is already posted');
    }
    if (entry.status === EntryStatus.VOID) {
      throw new BadRequestException('A voided entry cannot be posted');
    }

    this.assertBalanced(entry.lines);

    const updated = await this.prisma.journalEntry.update({
      where: { id: entryId },
      data: { status: EntryStatus.POSTED, postedAt: new Date() },
      include: ENTRY_INCLUDE,
    });
    return this.withTotal(updated);
  }

  async void(organizationId: string, entryId: string) {
    const entry = await this.get(organizationId, entryId);
    if (entry.source !== JournalSource.MANUAL) {
      throw new BadRequestException(
        'This entry belongs to a document. Void the invoice, bill or payment instead.',
      );
    }
    if (entry.status === EntryStatus.VOID) {
      throw new BadRequestException('This entry is already void');
    }
    if (entry.status === EntryStatus.DRAFT) {
      throw new BadRequestException('Draft entries can be deleted, not voided');
    }

    const updated = await this.prisma.journalEntry.update({
      where: { id: entryId },
      data: { status: EntryStatus.VOID, voidedAt: new Date() },
      include: ENTRY_INCLUDE,
    });
    return this.withTotal(updated);
  }

  async remove(organizationId: string, entryId: string) {
    const entry = await this.get(organizationId, entryId);
    if (entry.status !== EntryStatus.DRAFT) {
      throw new BadRequestException('Only draft entries can be deleted');
    }
    if (entry.source !== JournalSource.MANUAL) {
      throw new BadRequestException('This entry belongs to a document and cannot be deleted');
    }
    await this.prisma.journalEntry.delete({ where: { id: entryId } });
    return { removed: true };
  }

  /**
   * Normalizes and validates journal lines. Throws when the entry is
   * unbalanced, uses an unknown account or has invalid line amounts.
   */
  private async prepareLines(organizationId: string, lines: JournalLineDto[]) {
    let totalDebit = new Prisma.Decimal(0);
    let totalCredit = new Prisma.Decimal(0);

    const prepared = lines.map((line) => {
      const debit = new Prisma.Decimal(line.debit ?? 0);
      const credit = new Prisma.Decimal(line.credit ?? 0);

      if (debit.isNegative() || credit.isNegative()) {
        throw new BadRequestException('Debit and credit amounts cannot be negative');
      }
      if (debit.isZero() && credit.isZero()) {
        throw new BadRequestException('Every line needs a debit or a credit amount');
      }
      if (!debit.isZero() && !credit.isZero()) {
        throw new BadRequestException('A line can have a debit or a credit, not both');
      }

      totalDebit = totalDebit.plus(debit);
      totalCredit = totalCredit.plus(credit);

      return {
        accountId: line.accountId,
        description: line.description?.trim(),
        debit,
        credit,
      };
    });

    if (!totalDebit.equals(totalCredit)) {
      const difference = totalDebit.minus(totalCredit).abs().toFixed(2);
      throw new BadRequestException(
        `Journal entry is out of balance by ${difference}. Debits must equal credits.`,
      );
    }

    const uniqueAccountIds = [...new Set(prepared.map((line) => line.accountId))];
    const accounts = await this.prisma.account.findMany({
      where: { id: { in: uniqueAccountIds }, organizationId },
      select: { id: true, isActive: true },
    });
    if (accounts.length !== uniqueAccountIds.length) {
      throw new BadRequestException('One or more accounts do not belong to this organization');
    }
    if (accounts.some((account) => !account.isActive)) {
      throw new BadRequestException('Inactive accounts cannot be used in journal entries');
    }

    return prepared;
  }

  private assertBalanced(lines: { debit: Prisma.Decimal; credit: Prisma.Decimal }[]) {
    const debit = lines.reduce((sum, line) => sum.plus(line.debit), new Prisma.Decimal(0));
    const credit = lines.reduce((sum, line) => sum.plus(line.credit), new Prisma.Decimal(0));
    if (!debit.equals(credit)) {
      throw new BadRequestException('Journal entry is not balanced');
    }
  }

  private withTotal<T extends { lines: { debit: Prisma.Decimal }[] }>(entry: T) {
    const total = entry.lines.reduce((sum, line) => sum.plus(line.debit), new Prisma.Decimal(0));
    return { ...entry, totalDebit: total.toFixed(2) };
  }
}
