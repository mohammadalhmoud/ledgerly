import { BadRequestException } from '@nestjs/common';
import { EntryStatus, JournalSource, Prisma } from '@prisma/client';
import { LedgerService } from './ledger.service';
import { todayDateOnly, toDateOnly } from '../common/utils';

describe('LedgerService', () => {
  const orgId = 'org-1';

  function makeService(lockedThrough: Date | null = null) {
    const prisma = {
      organizationSettings: {
        findUnique: jest
          .fn()
          .mockResolvedValue(lockedThrough ? { booksLockedThrough: lockedThrough } : null),
      },
    } as any;

    return { service: new LedgerService(prisma), prisma };
  }

  describe('assertPeriodOpen', () => {
    it('allows posting when no lock date is set', async () => {
      const { service } = makeService(null);
      await expect(service.assertPeriodOpen(orgId, '2026-01-15')).resolves.toBeUndefined();
    });

    it('allows posting after the lock date', async () => {
      const { service } = makeService(toDateOnly('2026-01-31'));
      await expect(service.assertPeriodOpen(orgId, '2026-02-01')).resolves.toBeUndefined();
    });

    it('rejects posting on or before the lock date', async () => {
      const { service } = makeService(toDateOnly('2026-01-31'));
      await expect(service.assertPeriodOpen(orgId, '2026-01-31')).rejects.toThrow(
        BadRequestException,
      );
      await expect(service.assertPeriodOpen(orgId, '2026-01-01')).rejects.toThrow(
        'The books are locked through 2026-01-31',
      );
    });
  });

  describe('resolveReversalDate', () => {
    it('uses the original date when the period is open', async () => {
      const { service } = makeService(toDateOnly('2026-01-31'));
      const originalDate = toDateOnly('2026-02-15');
      await expect(service.resolveReversalDate(orgId, originalDate)).resolves.toEqual(originalDate);
    });

    it('uses today when the original entry is in a closed period and today is open', async () => {
      const { service } = makeService(toDateOnly('2020-01-31'));
      const originalDate = toDateOnly('2020-01-15');
      await expect(service.resolveReversalDate(orgId, originalDate)).resolves.toEqual(
        todayDateOnly(),
      );
    });

    it('throws when both the original date and today are locked', async () => {
      const futureLock = new Date(Date.now() + 86_400_000 * 30);
      const { service } = makeService(toDateOnly(futureLock));
      await expect(service.resolveReversalDate(orgId, toDateOnly('2026-01-15'))).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  describe('createReversal', () => {
    it('creates mirrored debit/credit lines and marks the original entry voided', async () => {
      const { service } = makeService(null);
      const originalDate = toDateOnly('2026-03-10');

      const tx = {
        organizationSettings: {
          findUnique: jest.fn().mockResolvedValue({ booksLockedThrough: null }),
        },
        counter: {
          upsert: jest.fn().mockResolvedValue({ value: 2 }),
        },
        journalEntry: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'je-1',
            organizationId: orgId,
            number: 1,
            date: originalDate,
            memo: 'Office supplies',
            reference: 'REF-1',
            status: EntryStatus.POSTED,
            reversedBy: null,
            lines: [
              {
                accountId: 'acc-exp',
                description: 'Paper',
                debit: new Prisma.Decimal('150.00'),
                credit: new Prisma.Decimal('0.00'),
              },
              {
                accountId: 'acc-cash',
                description: null,
                debit: new Prisma.Decimal('0.00'),
                credit: new Prisma.Decimal('150.00'),
              },
            ],
          }),
          create: jest.fn().mockImplementation(async ({ data }) => ({ id: 'je-2', ...data })),
          update: jest.fn().mockResolvedValue({}),
        },
      } as any;

      const reversal = await service.createReversal(tx, {
        organizationId: orgId,
        entryId: 'je-1',
        actorId: 'user-1',
      });

      expect(reversal.source).toBe(JournalSource.REVERSAL);
      expect(reversal.reversalOfId).toBe('je-1');
      expect(reversal.status).toBe(EntryStatus.POSTED);
      expect(tx.journalEntry.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            lines: {
              create: [
                {
                  accountId: 'acc-exp',
                  description: 'Reversal: Paper',
                  debit: new Prisma.Decimal('0.00'),
                  credit: new Prisma.Decimal('150.00'),
                },
                {
                  accountId: 'acc-cash',
                  description: 'Reversal',
                  debit: new Prisma.Decimal('150.00'),
                  credit: new Prisma.Decimal('0.00'),
                },
              ],
            },
          }),
        }),
      );
      expect(tx.journalEntry.update).toHaveBeenCalledWith({
        where: { id: 'je-1' },
        data: { voidedAt: expect.any(Date) },
      });
    });

    it('rejects reversing an entry that is not posted or already reversed', async () => {
      const { service } = makeService(null);
      const tx = {
        journalEntry: {
          findFirst: jest
            .fn()
            .mockResolvedValueOnce({ id: 'je-1', status: EntryStatus.DRAFT, reversedBy: null })
            .mockResolvedValueOnce({
              id: 'je-2',
              status: EntryStatus.POSTED,
              reversedBy: { id: 'je-3', number: 3 },
            }),
        },
      } as any;

      await expect(
        service.createReversal(tx, { organizationId: orgId, entryId: 'je-1' }),
      ).rejects.toThrow('Only posted journal entries can be reversed');

      await expect(
        service.createReversal(tx, { organizationId: orgId, entryId: 'je-2' }),
      ).rejects.toThrow('This journal entry has already been reversed');
    });
  });
});
