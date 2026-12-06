import { BadRequestException } from '@nestjs/common';
import { EntryStatus, JournalSource, Prisma } from '@prisma/client';
import { JournalService } from './journal.service';
import { toDateOnly } from '../common/utils';

describe('JournalService', () => {
  const orgId = 'org-1';
  const userId = 'user-1';

  function makeService() {
    const prisma: any = {
      account: {
        findMany: jest.fn().mockResolvedValue([
          { id: 'acc-1', isActive: true },
          { id: 'acc-2', isActive: true },
        ]),
      },
      journalEntry: {
        findFirst: jest.fn(),
        update: jest.fn(),
      },
      $transaction: jest.fn(async (cb: (tx: any) => Promise<any>) => cb(prisma)),
    };

    const audit: any = { record: jest.fn().mockResolvedValue(undefined) };
    const ledger: any = {
      assertPeriodOpen: jest.fn().mockResolvedValue(undefined),
      createReversal: jest.fn().mockResolvedValue({ id: 'je-rev', number: 2 }),
    };

    return {
      service: new JournalService(prisma, audit, ledger),
      prisma,
      audit,
      ledger,
    };
  }

  describe('create validation', () => {
    it('rejects unbalanced journal entries', async () => {
      const { service } = makeService();
      await expect(
        service.create(
          orgId,
          {
            date: '2026-03-01',
            lines: [
              { accountId: 'acc-1', debit: 100, credit: 0 },
              { accountId: 'acc-2', debit: 0, credit: 90 },
            ],
          },
          userId,
        ),
      ).rejects.toThrow('Journal entry is out of balance by 10.00');
    });

    it('rejects negative amounts, zero lines, and lines with both debit and credit', async () => {
      const { service } = makeService();

      await expect(
        service.create(
          orgId,
          {
            date: '2026-03-01',
            lines: [{ accountId: 'acc-1', debit: -10, credit: 0 }],
          },
          userId,
        ),
      ).rejects.toThrow('Debit and credit amounts cannot be negative');

      await expect(
        service.create(
          orgId,
          {
            date: '2026-03-01',
            lines: [{ accountId: 'acc-1', debit: 0, credit: 0 }],
          },
          userId,
        ),
      ).rejects.toThrow('Every line needs a debit or a credit amount');

      await expect(
        service.create(
          orgId,
          {
            date: '2026-03-01',
            lines: [{ accountId: 'acc-1', debit: 50, credit: 50 }],
          },
          userId,
        ),
      ).rejects.toThrow('A line can have a debit or a credit, not both');
    });

    it('rejects accounts outside the organization or inactive accounts', async () => {
      const { service, prisma } = makeService();
      prisma.account.findMany.mockResolvedValueOnce([{ id: 'acc-1', isActive: true }]);

      await expect(
        service.create(
          orgId,
          {
            date: '2026-03-01',
            lines: [
              { accountId: 'acc-1', debit: 50, credit: 0 },
              { accountId: 'acc-other', debit: 0, credit: 50 },
            ],
          },
          userId,
        ),
      ).rejects.toThrow('One or more accounts do not belong to this organization');

      prisma.account.findMany.mockResolvedValueOnce([
        { id: 'acc-1', isActive: true },
        { id: 'acc-2', isActive: false },
      ]);

      await expect(
        service.create(
          orgId,
          {
            date: '2026-03-01',
            lines: [
              { accountId: 'acc-1', debit: 50, credit: 0 },
              { accountId: 'acc-2', debit: 0, credit: 50 },
            ],
          },
          userId,
        ),
      ).rejects.toThrow('Inactive accounts cannot be used in journal entries');
    });
  });

  describe('post', () => {
    it('enforces period lock and posts a balanced draft entry', async () => {
      const { service, prisma, ledger, audit } = makeService();
      const draft = {
        id: 'je-1',
        organizationId: orgId,
        number: 1,
        date: toDateOnly('2026-03-01'),
        status: EntryStatus.DRAFT,
        source: JournalSource.MANUAL,
        lines: [
          { debit: new Prisma.Decimal('200.00'), credit: new Prisma.Decimal('0.00') },
          { debit: new Prisma.Decimal('0.00'), credit: new Prisma.Decimal('200.00') },
        ],
      };

      prisma.journalEntry.findFirst.mockResolvedValue(draft);
      prisma.journalEntry.update.mockResolvedValue({ ...draft, status: EntryStatus.POSTED });

      const result = await service.post(orgId, 'je-1', userId);

      expect(ledger.assertPeriodOpen).toHaveBeenCalledWith(orgId, draft.date, prisma);
      expect(result.status).toBe(EntryStatus.POSTED);
      expect(result.totalDebit).toBe('200.00');
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'journal.posted', entityId: 'je-1' }),
        prisma,
      );
    });

    it('rejects posting an already posted or voided entry', async () => {
      const { service, prisma } = makeService();
      prisma.journalEntry.findFirst
        .mockResolvedValueOnce({
          id: 'je-1',
          status: EntryStatus.POSTED,
          lines: [],
        })
        .mockResolvedValueOnce({
          id: 'je-2',
          status: EntryStatus.VOID,
          lines: [],
        });

      await expect(service.post(orgId, 'je-1', userId)).rejects.toThrow(BadRequestException);
      await expect(service.post(orgId, 'je-2', userId)).rejects.toThrow(
        'A voided entry cannot be posted',
      );
    });
  });

  describe('void', () => {
    it('rejects voiding document-backed or draft entries', async () => {
      const { service, prisma } = makeService();
      prisma.journalEntry.findFirst
        .mockResolvedValueOnce({
          id: 'je-inv',
          source: JournalSource.INVOICE,
          status: EntryStatus.POSTED,
          lines: [],
        })
        .mockResolvedValueOnce({
          id: 'je-draft',
          source: JournalSource.MANUAL,
          status: EntryStatus.DRAFT,
          lines: [],
        });

      await expect(service.void(orgId, 'je-inv', userId)).rejects.toThrow(
        'Void the invoice, bill or payment instead',
      );
      await expect(service.void(orgId, 'je-draft', userId)).rejects.toThrow(
        'Draft entries can be deleted, not voided',
      );
    });
  });
});
