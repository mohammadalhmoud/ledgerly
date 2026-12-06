import { BadRequestException, Injectable } from '@nestjs/common';
import { EntryStatus, JournalSource, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { nextNumber, todayDateOnly, toDateOnly } from '../common/utils';

type Database = Prisma.TransactionClient | PrismaService;

/**
 * Shared ledger rules: period locking and reversal entries.
 *
 * Posted entries are never mutated or removed from the ledger. Voiding a
 * document or a manual entry creates a second, mirrored entry so the original
 * posting and its correction both stay visible in the audit trail.
 */
@Injectable()
export class LedgerService {
  constructor(private readonly prisma: PrismaService) {}

  async getLockDate(organizationId: string, db: Database = this.prisma): Promise<Date | null> {
    const settings = await db.organizationSettings.findUnique({
      where: { organizationId },
      select: { booksLockedThrough: true },
    });
    return settings?.booksLockedThrough ?? null;
  }

  async assertPeriodOpen(
    organizationId: string,
    date: string | Date,
    db: Database = this.prisma,
  ): Promise<void> {
    const lockedThrough = await this.getLockDate(organizationId, db);
    if (!lockedThrough) return;

    const postingDate = toDateOnly(date);
    if (postingDate.getTime() <= lockedThrough.getTime()) {
      throw new BadRequestException(
        `The books are locked through ${lockedThrough.toISOString().slice(0, 10)}. ` +
          'Choose a later date or ask an admin to unlock the period.',
      );
    }
  }

  /**
   * Reversals normally land on the same date as the original entry. If the
   * original is inside a closed period, the correction is posted today so the
   * closed period is never changed.
   */
  async resolveReversalDate(
    organizationId: string,
    originalDate: Date,
    db: Database = this.prisma,
  ): Promise<Date> {
    const lockedThrough = await this.getLockDate(organizationId, db);
    if (!lockedThrough || originalDate.getTime() > lockedThrough.getTime()) {
      return originalDate;
    }

    const today = todayDateOnly();
    if (today.getTime() <= lockedThrough.getTime()) {
      throw new BadRequestException(
        `The books are locked through ${lockedThrough.toISOString().slice(0, 10)}. ` +
          'Reopen the period before voiding entries dated on or before that date.',
      );
    }
    return today;
  }

  async createReversal(
    tx: Prisma.TransactionClient,
    input: {
      organizationId: string;
      entryId: string;
      actorId?: string | null;
      memo?: string;
    },
  ) {
    const original = await tx.journalEntry.findFirst({
      where: { id: input.entryId, organizationId: input.organizationId },
      include: { lines: true, reversedBy: { select: { id: true, number: true } } },
    });
    if (!original) throw new BadRequestException('Journal entry not found');
    if (original.reversedBy) {
      throw new BadRequestException('This journal entry has already been reversed');
    }
    if (original.status !== EntryStatus.POSTED) {
      throw new BadRequestException('Only posted journal entries can be reversed');
    }

    const date = await this.resolveReversalDate(input.organizationId, original.date, tx);
    const number = await nextNumber(tx, input.organizationId, 'journal');
    const originalLabel = `JE-${String(original.number).padStart(4, '0')}`;

    const reversal = await tx.journalEntry.create({
      data: {
        organizationId: input.organizationId,
        number,
        date,
        memo:
          input.memo ?? `Reversal of ${originalLabel}${original.memo ? ` · ${original.memo}` : ''}`,
        reference: original.reference,
        status: EntryStatus.POSTED,
        source: JournalSource.REVERSAL,
        postedAt: new Date(),
        createdById: input.actorId ?? null,
        reversalOfId: original.id,
        lines: {
          create: original.lines.map((line) => ({
            accountId: line.accountId,
            description: line.description ? `Reversal: ${line.description}` : 'Reversal',
            debit: line.credit,
            credit: line.debit,
          })),
        },
      },
      include: { lines: true },
    });

    await tx.journalEntry.update({
      where: { id: original.id },
      data: { voidedAt: new Date() },
    });

    return reversal;
  }
}
