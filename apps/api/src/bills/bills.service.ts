import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  AccountType,
  BillStatus,
  ContactType,
  EntryStatus,
  JournalSource,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { LedgerService } from '../ledger/ledger.service';
import { formatDocNumber, nextNumber, todayDateOnly, toDateOnly } from '../common/utils';
import { BillLineDto, CreateBillDto } from './dto/bill.dto';
import { ListBillsQuery } from './dto/list-bills.query';

const LIST_INCLUDE = {
  contact: { select: { id: true, name: true, company: true, email: true } },
  payments: { select: { amount: true, voidedAt: true } },
  journalEntry: { select: { id: true, number: true, status: true } },
};

const DETAIL_INCLUDE = {
  contact: true,
  lines: {
    include: { account: { select: { id: true, code: true, name: true, type: true } } },
    orderBy: { position: 'asc' as const },
  },
  payments: {
    orderBy: { date: 'desc' as const },
    include: { account: { select: { id: true, code: true, name: true } } },
  },
  journalEntry: { select: { id: true, number: true, status: true, date: true } },
};

@Injectable()
export class BillsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly ledger: LedgerService,
  ) {}

  async list(organizationId: string, query: ListBillsQuery) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 25;
    const numericSearch = query.search && /^\d+$/.test(query.search) ? Number(query.search) : null;

    const where: Prisma.BillWhereInput = {
      organizationId,
      ...(query.status && { status: query.status }),
      ...(query.contactId && { contactId: query.contactId }),
      ...(query.search && {
        OR: [
          { contact: { name: { contains: query.search, mode: 'insensitive' } } },
          { notes: { contains: query.search, mode: 'insensitive' } },
          ...(numericSearch !== null ? [{ number: numericSearch }] : []),
        ],
      }),
    };

    const [total, bills] = await Promise.all([
      this.prisma.bill.count({ where }),
      this.prisma.bill.findMany({
        where,
        include: LIST_INCLUDE,
        orderBy: [{ billDate: 'desc' }, { number: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    return {
      data: bills.map((bill) => this.decorate(bill)),
      meta: {
        page,
        pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      },
    };
  }

  async get(organizationId: string, billId: string) {
    const bill = await this.prisma.bill.findFirst({
      where: { id: billId, organizationId },
      include: DETAIL_INCLUDE,
    });
    if (!bill) throw new NotFoundException('Bill not found');
    return this.decorate(bill);
  }

  async create(organizationId: string, dto: CreateBillDto, actorId?: string) {
    const { lines, subtotal } = await this.prepareLines(organizationId, dto.lines);
    await this.assertVendor(organizationId, dto.contactId);
    this.assertDates(dto.billDate, dto.dueDate);

    return this.prisma.$transaction(async (tx) => {
      const number = await nextNumber(tx, organizationId, 'bill');
      const bill = await tx.bill.create({
        data: {
          organizationId,
          number,
          contactId: dto.contactId,
          billDate: toDateOnly(dto.billDate),
          dueDate: toDateOnly(dto.dueDate),
          notes: dto.notes?.trim(),
          subtotal,
          total: subtotal,
          lines: { create: lines },
        },
        include: DETAIL_INCLUDE,
      });
      await this.audit.record(
        {
          organizationId,
          actorId,
          action: 'bill.created',
          entityType: 'BILL',
          entityId: bill.id,
          summary: `Created draft bill ${formatDocNumber('BILL', bill.number)} from ${bill.contact.name}`,
          metadata: {
            number: bill.number,
            total: bill.total.toFixed(2),
            contactId: bill.contactId,
          },
        },
        tx,
      );
      return this.decorate(bill);
    });
  }

  async update(organizationId: string, billId: string, dto: CreateBillDto, actorId?: string) {
    const existing = await this.get(organizationId, billId);
    if (existing.status !== BillStatus.DRAFT) {
      throw new BadRequestException('Only draft bills can be edited');
    }

    const { lines, subtotal } = await this.prepareLines(organizationId, dto.lines);
    await this.assertVendor(organizationId, dto.contactId);
    this.assertDates(dto.billDate, dto.dueDate);

    return this.prisma.$transaction(async (tx) => {
      await tx.billLine.deleteMany({ where: { billId } });
      const bill = await tx.bill.update({
        where: { id: billId },
        data: {
          contactId: dto.contactId,
          billDate: toDateOnly(dto.billDate),
          dueDate: toDateOnly(dto.dueDate),
          notes: dto.notes?.trim(),
          subtotal,
          total: subtotal,
          lines: { create: lines },
        },
        include: DETAIL_INCLUDE,
      });
      await this.audit.record(
        {
          organizationId,
          actorId,
          action: 'bill.updated',
          entityType: 'BILL',
          entityId: billId,
          summary: `Updated draft bill ${formatDocNumber('BILL', bill.number)}`,
          metadata: {
            number: bill.number,
            total: bill.total.toFixed(2),
            previousTotal: existing.total.toFixed(2),
          },
        },
        tx,
      );
      return this.decorate(bill);
    });
  }

  async receive(organizationId: string, billId: string, actorId?: string) {
    const bill = await this.get(organizationId, billId);
    if (bill.status !== BillStatus.DRAFT) {
      throw new BadRequestException('Only draft bills can be received');
    }

    const settings = await this.prisma.organizationSettings.findUnique({
      where: { organizationId },
      include: { defaultApAccount: true },
    });
    const apAccount = settings?.defaultApAccount;
    if (!apAccount || !apAccount.isActive) {
      throw new BadRequestException(
        'Set an active default Accounts Payable account in Settings before receiving bills.',
      );
    }
    if (apAccount.type !== AccountType.LIABILITY) {
      throw new BadRequestException('The default Accounts Payable account must be a liability');
    }

    const docNumber = formatDocNumber('BILL', bill.number);

    return this.prisma.$transaction(async (tx) => {
      await this.ledger.assertPeriodOpen(organizationId, bill.billDate, tx);
      const journalNumber = await nextNumber(tx, organizationId, 'journal');
      await tx.journalEntry.create({
        data: {
          organizationId,
          number: journalNumber,
          date: bill.billDate,
          memo: `Bill ${docNumber} · ${bill.contact.name}`,
          reference: docNumber,
          status: EntryStatus.POSTED,
          source: JournalSource.BILL,
          postedAt: new Date(),
          createdById: actorId ?? null,
          billId,
          lines: {
            create: [
              ...bill.lines.map((line) => ({
                accountId: line.accountId,
                description: line.description,
                debit: line.amount,
                credit: new Prisma.Decimal(0),
              })),
              {
                accountId: apAccount.id,
                description: `Bill ${docNumber}`,
                debit: new Prisma.Decimal(0),
                credit: bill.total,
              },
            ],
          },
        },
      });

      const updated = await tx.bill.update({
        where: { id: billId },
        data: { status: BillStatus.RECEIVED, postedAt: new Date() },
        include: DETAIL_INCLUDE,
      });
      await this.audit.record(
        {
          organizationId,
          actorId,
          action: 'bill.received',
          entityType: 'BILL',
          entityId: billId,
          summary: `Received bill ${docNumber} from ${bill.contact.name}`,
          metadata: {
            number: bill.number,
            total: bill.total.toFixed(2),
            journalNumber,
            billDate: bill.billDate.toISOString().slice(0, 10),
          },
        },
        tx,
      );
      return this.decorate(updated);
    });
  }

  async void(organizationId: string, billId: string, actorId?: string) {
    const bill = await this.get(organizationId, billId);
    if (bill.status === BillStatus.VOID) {
      throw new BadRequestException('This bill is already void');
    }
    const activePayments = bill.payments.filter((payment) => !payment.voidedAt);
    if (activePayments.length > 0) {
      throw new BadRequestException('Void the bill payments before voiding the bill');
    }

    const docNumber = formatDocNumber('BILL', bill.number);

    return this.prisma.$transaction(async (tx) => {
      let reversalNumber: number | null = null;
      if (bill.journalEntry) {
        const reversal = await this.ledger.createReversal(tx, {
          organizationId,
          entryId: bill.journalEntry.id,
          actorId,
          memo: `Reversal of bill ${docNumber} · ${bill.contact.name}`,
        });
        reversalNumber = reversal.number;
      }
      const updated = await tx.bill.update({
        where: { id: billId },
        data: { status: BillStatus.VOID, voidedAt: new Date() },
        include: DETAIL_INCLUDE,
      });
      await this.audit.record(
        {
          organizationId,
          actorId,
          action: 'bill.voided',
          entityType: 'BILL',
          entityId: billId,
          summary: `Voided bill ${docNumber}${reversalNumber ? ` with reversal JE-${String(reversalNumber).padStart(4, '0')}` : ''}`,
          metadata: {
            number: bill.number,
            total: bill.total.toFixed(2),
            reversalNumber,
          },
        },
        tx,
      );
      return this.decorate(updated);
    });
  }

  async remove(organizationId: string, billId: string, actorId?: string) {
    const bill = await this.get(organizationId, billId);
    if (bill.status !== BillStatus.DRAFT) {
      throw new BadRequestException('Only draft bills can be deleted');
    }
    return this.prisma.$transaction(async (tx) => {
      await tx.bill.delete({ where: { id: billId } });
      await this.audit.record(
        {
          organizationId,
          actorId,
          action: 'bill.deleted',
          entityType: 'BILL',
          entityId: billId,
          summary: `Deleted draft bill ${formatDocNumber('BILL', bill.number)}`,
          metadata: { number: bill.number, total: bill.total.toFixed(2) },
        },
        tx,
      );
      return { removed: true };
    });
  }

  private async prepareLines(organizationId: string, lines: BillLineDto[]) {
    const accountIds = [...new Set(lines.map((line) => line.accountId))];
    const accounts = await this.prisma.account.findMany({
      where: { id: { in: accountIds }, organizationId, isActive: true },
    });
    if (accounts.length !== accountIds.length) {
      throw new BadRequestException('One or more line accounts are invalid or inactive');
    }
    const invalid = accounts.find(
      (account) => account.type !== AccountType.EXPENSE && account.type !== AccountType.ASSET,
    );
    if (invalid) {
      throw new BadRequestException(
        `Account ${invalid.code} must be an expense or asset account on a bill`,
      );
    }

    let subtotal = new Prisma.Decimal(0);
    const prepared = lines.map((line, index) => {
      const quantity = new Prisma.Decimal(line.quantity);
      const unitPrice = new Prisma.Decimal(line.unitPrice);
      const amount = quantity.times(unitPrice).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
      if (amount.isZero()) {
        throw new BadRequestException('Each bill line must have a non-zero amount');
      }
      subtotal = subtotal.plus(amount);
      return {
        accountId: line.accountId,
        description: line.description.trim(),
        quantity,
        unitPrice,
        amount,
        position: index,
      };
    });

    return { lines: prepared, subtotal };
  }

  private async assertVendor(organizationId: string, contactId: string) {
    const contact = await this.prisma.contact.findFirst({
      where: { id: contactId, organizationId },
    });
    if (!contact) throw new BadRequestException('Vendor not found');
    if (!contact.isActive) throw new BadRequestException('Vendor is inactive');
    if (contact.type !== ContactType.VENDOR && contact.type !== ContactType.BOTH) {
      throw new BadRequestException('That contact is not a vendor');
    }
  }

  private assertDates(billDate: string, dueDate: string) {
    if (toDateOnly(dueDate).getTime() < toDateOnly(billDate).getTime()) {
      throw new BadRequestException('Due date cannot be before the bill date');
    }
  }

  private decorate<
    T extends {
      total: Prisma.Decimal;
      dueDate: Date;
      status: BillStatus;
      payments: { amount: Prisma.Decimal; voidedAt: Date | null }[];
    },
  >(bill: T) {
    const paid = bill.payments
      .filter((payment) => !payment.voidedAt)
      .reduce((sum, payment) => sum.plus(payment.amount), new Prisma.Decimal(0));
    const balance = bill.total.minus(paid);
    const isOverdue =
      (bill.status === BillStatus.RECEIVED || bill.status === BillStatus.PARTIALLY_PAID) &&
      bill.dueDate.getTime() < todayDateOnly().getTime();

    return {
      ...bill,
      amountPaid: paid.toFixed(2),
      balance: balance.toFixed(2),
      isOverdue,
    };
  }
}
