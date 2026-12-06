import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { EntryStatus, JournalSource, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { LedgerService } from '../ledger/ledger.service';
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
  reversalOf: { select: { id: true, number: true } },
  reversedBy: { select: { id: true, number: true } },
};

@Injectable()
export class JournalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly ledger: LedgerService,
  ) {}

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
      await this.audit.record(
        {
          organizationId,
          actorId: userId,
          action: 'journal.created',
          entityType: 'JOURNAL_ENTRY',
          entityId: entry.id,
          summary: `Created draft journal entry JE-${String(entry.number).padStart(4, '0')}`,
          metadata: {
            number: entry.number,
            date: entry.date.toISOString().slice(0, 10),
            totalDebit: entry.lines
              .reduce((sum, line) => sum.plus(line.debit), new Prisma.Decimal(0))
              .toFixed(2),
          },
        },
        tx,
      );
      return this.withTotal(entry);
    });
  }

  async update(
    organizationId: string,
    entryId: string,
    dto: CreateJournalEntryDto,
    actorId?: string,
  ) {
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
      await this.audit.record(
        {
          organizationId,
          actorId,
          action: 'journal.updated',
          entityType: 'JOURNAL_ENTRY',
          entityId: entryId,
          summary: `Updated draft journal entry JE-${String(updated.number).padStart(4, '0')}`,
          metadata: { number: updated.number, date: updated.date.toISOString().slice(0, 10) },
        },
        tx,
      );
      return this.withTotal(updated);
    });
  }

  async post(organizationId: string, entryId: string, actorId?: string) {
    const entry = await this.get(organizationId, entryId);
    if (entry.status === EntryStatus.POSTED) {
      throw new BadRequestException('This entry is already posted');
    }
    if (entry.status === EntryStatus.VOID) {
      throw new BadRequestException('A voided entry cannot be posted');
    }

    this.assertBalanced(entry.lines);

    return this.prisma.$transaction(async (tx) => {
      await this.ledger.assertPeriodOpen(organizationId, entry.date, tx);
      const updated = await tx.journalEntry.update({
        where: { id: entryId },
        data: { status: EntryStatus.POSTED, postedAt: new Date() },
        include: ENTRY_INCLUDE,
      });
      await this.audit.record(
        {
          organizationId,
          actorId,
          action: 'journal.posted',
          entityType: 'JOURNAL_ENTRY',
          entityId: entryId,
          summary: `Posted journal entry JE-${String(updated.number).padStart(4, '0')}`,
          metadata: {
            number: updated.number,
            date: updated.date.toISOString().slice(0, 10),
            totalDebit: entry.totalDebit,
          },
        },
        tx,
      );
      return this.withTotal(updated);
    });
  }

  async void(organizationId: string, entryId: string, actorId?: string) {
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
    if (entry.voidedAt || entry.reversedBy) {
      throw new BadRequestException('This entry has already been reversed');
    }

    return this.prisma.$transaction(async (tx) => {
      const reversal = await this.ledger.createReversal(tx, {
        organizationId,
        entryId,
        actorId,
        memo: `Reversal of JE-${String(entry.number).padStart(4, '0')}${entry.memo ? ` · ${entry.memo}` : ''}`,
      });
      const updated = await tx.journalEntry.findUniqueOrThrow({
        where: { id: entryId },
        include: ENTRY_INCLUDE,
      });
      await this.audit.record(
        {
          organizationId,
          actorId,
          action: 'journal.voided',
          entityType: 'JOURNAL_ENTRY',
          entityId: entryId,
          summary: `Voided journal entry JE-${String(entry.number).padStart(4, '0')} with reversal JE-${String(reversal.number).padStart(4, '0')}`,
          metadata: {
            number: entry.number,
            reversalNumber: reversal.number,
            totalDebit: entry.totalDebit,
          },
        },
        tx,
      );
      return this.withTotal(updated);
    });
  }

  async remove(organizationId: string, entryId: string, actorId?: string) {
    const entry = await this.get(organizationId, entryId);
    if (entry.status !== EntryStatus.DRAFT) {
      throw new BadRequestException('Only draft entries can be deleted');
    }
    if (entry.source !== JournalSource.MANUAL) {
      throw new BadRequestException('This entry belongs to a document and cannot be deleted');
    }
    return this.prisma.$transaction(async (tx) => {
      await tx.journalEntry.delete({ where: { id: entryId } });
      await this.audit.record(
        {
          organizationId,
          actorId,
          action: 'journal.deleted',
          entityType: 'JOURNAL_ENTRY',
          entityId: entryId,
          summary: `Deleted draft journal entry JE-${String(entry.number).padStart(4, '0')}`,
          metadata: { number: entry.number, totalDebit: entry.totalDebit },
        },
        tx,
      );
      return { removed: true };
    });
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
