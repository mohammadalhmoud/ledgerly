import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  AccountType,
  ContactType,
  EntryStatus,
  InvoiceStatus,
  JournalSource,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { LedgerService } from '../ledger/ledger.service';
import { formatDocNumber, nextNumber, todayDateOnly, toDateOnly } from '../common/utils';
import { CreateInvoiceDto, InvoiceLineDto } from './dto/invoice.dto';
import { ListInvoicesQuery } from './dto/list-invoices.query';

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
export class InvoicesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly ledger: LedgerService,
  ) {}

  async list(organizationId: string, query: ListInvoicesQuery) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 25;
    const numericSearch = query.search && /^\d+$/.test(query.search) ? Number(query.search) : null;

    const where: Prisma.InvoiceWhereInput = {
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

    const [total, invoices] = await Promise.all([
      this.prisma.invoice.count({ where }),
      this.prisma.invoice.findMany({
        where,
        include: LIST_INCLUDE,
        orderBy: [{ issueDate: 'desc' }, { number: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    return {
      data: invoices.map((invoice) => this.decorate(invoice)),
      meta: {
        page,
        pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      },
    };
  }

  async get(organizationId: string, invoiceId: string) {
    const invoice = await this.prisma.invoice.findFirst({
      where: { id: invoiceId, organizationId },
      include: DETAIL_INCLUDE,
    });
    if (!invoice) throw new NotFoundException('Invoice not found');
    return this.decorate(invoice);
  }

  async create(organizationId: string, dto: CreateInvoiceDto, actorId?: string) {
    const { lines, subtotal } = await this.prepareLines(organizationId, dto.lines);
    await this.assertCustomer(organizationId, dto.contactId);
    this.assertDates(dto.issueDate, dto.dueDate);

    return this.prisma.$transaction(async (tx) => {
      const number = await nextNumber(tx, organizationId, 'invoice');
      const invoice = await tx.invoice.create({
        data: {
          organizationId,
          number,
          contactId: dto.contactId,
          issueDate: toDateOnly(dto.issueDate),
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
          action: 'invoice.created',
          entityType: 'INVOICE',
          entityId: invoice.id,
          summary: `Created draft invoice ${formatDocNumber('INV', invoice.number)} for ${invoice.contact.name}`,
          metadata: {
            number: invoice.number,
            total: invoice.total.toFixed(2),
            contactId: invoice.contactId,
          },
        },
        tx,
      );
      return this.decorate(invoice);
    });
  }

  async update(organizationId: string, invoiceId: string, dto: CreateInvoiceDto, actorId?: string) {
    const existing = await this.get(organizationId, invoiceId);
    if (existing.status !== InvoiceStatus.DRAFT) {
      throw new BadRequestException('Only draft invoices can be edited');
    }

    const { lines, subtotal } = await this.prepareLines(organizationId, dto.lines);
    await this.assertCustomer(organizationId, dto.contactId);
    this.assertDates(dto.issueDate, dto.dueDate);

    return this.prisma.$transaction(async (tx) => {
      await tx.invoiceLine.deleteMany({ where: { invoiceId } });
      const invoice = await tx.invoice.update({
        where: { id: invoiceId },
        data: {
          contactId: dto.contactId,
          issueDate: toDateOnly(dto.issueDate),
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
          action: 'invoice.updated',
          entityType: 'INVOICE',
          entityId: invoiceId,
          summary: `Updated draft invoice ${formatDocNumber('INV', invoice.number)}`,
          metadata: {
            number: invoice.number,
            total: invoice.total.toFixed(2),
            previousTotal: existing.total.toFixed(2),
          },
        },
        tx,
      );
      return this.decorate(invoice);
    });
  }

  async send(organizationId: string, invoiceId: string, actorId?: string) {
    const invoice = await this.get(organizationId, invoiceId);
    if (invoice.status !== InvoiceStatus.DRAFT) {
      throw new BadRequestException('Only draft invoices can be sent');
    }

    const settings = await this.prisma.organizationSettings.findUnique({
      where: { organizationId },
      include: { defaultArAccount: true },
    });
    const arAccount = settings?.defaultArAccount;
    if (!arAccount || !arAccount.isActive) {
      throw new BadRequestException(
        'Set an active default Accounts Receivable account in Settings before sending invoices.',
      );
    }
    if (arAccount.type !== AccountType.ASSET) {
      throw new BadRequestException('The default Accounts Receivable account must be an asset');
    }

    const docNumber = formatDocNumber('INV', invoice.number);

    return this.prisma.$transaction(async (tx) => {
      await this.ledger.assertPeriodOpen(organizationId, invoice.issueDate, tx);
      const journalNumber = await nextNumber(tx, organizationId, 'journal');
      await tx.journalEntry.create({
        data: {
          organizationId,
          number: journalNumber,
          date: invoice.issueDate,
          memo: `Invoice ${docNumber} · ${invoice.contact.name}`,
          reference: docNumber,
          status: EntryStatus.POSTED,
          source: JournalSource.INVOICE,
          postedAt: new Date(),
          createdById: actorId ?? null,
          invoiceId,
          lines: {
            create: [
              {
                accountId: arAccount.id,
                description: `Invoice ${docNumber}`,
                debit: invoice.total,
                credit: new Prisma.Decimal(0),
              },
              ...invoice.lines.map((line) => ({
                accountId: line.accountId,
                description: line.description,
                debit: new Prisma.Decimal(0),
                credit: line.amount,
              })),
            ],
          },
        },
      });

      const updated = await tx.invoice.update({
        where: { id: invoiceId },
        data: { status: InvoiceStatus.SENT, postedAt: new Date() },
        include: DETAIL_INCLUDE,
      });
      await this.audit.record(
        {
          organizationId,
          actorId,
          action: 'invoice.sent',
          entityType: 'INVOICE',
          entityId: invoiceId,
          summary: `Sent invoice ${docNumber} to ${invoice.contact.name}`,
          metadata: {
            number: invoice.number,
            total: invoice.total.toFixed(2),
            journalNumber,
            issueDate: invoice.issueDate.toISOString().slice(0, 10),
          },
        },
        tx,
      );
      return this.decorate(updated);
    });
  }

  async void(organizationId: string, invoiceId: string, actorId?: string) {
    const invoice = await this.get(organizationId, invoiceId);
    if (invoice.status === InvoiceStatus.VOID) {
      throw new BadRequestException('This invoice is already void');
    }
    const activePayments = invoice.payments.filter((payment) => !payment.voidedAt);
    if (activePayments.length > 0) {
      throw new BadRequestException('Void the invoice payments before voiding the invoice');
    }

    const docNumber = formatDocNumber('INV', invoice.number);

    return this.prisma.$transaction(async (tx) => {
      let reversalNumber: number | null = null;
      if (invoice.journalEntry) {
        const reversal = await this.ledger.createReversal(tx, {
          organizationId,
          entryId: invoice.journalEntry.id,
          actorId,
          memo: `Reversal of invoice ${docNumber} · ${invoice.contact.name}`,
        });
        reversalNumber = reversal.number;
      }
      const updated = await tx.invoice.update({
        where: { id: invoiceId },
        data: { status: InvoiceStatus.VOID, voidedAt: new Date() },
        include: DETAIL_INCLUDE,
      });
      await this.audit.record(
        {
          organizationId,
          actorId,
          action: 'invoice.voided',
          entityType: 'INVOICE',
          entityId: invoiceId,
          summary: `Voided invoice ${docNumber}${reversalNumber ? ` with reversal JE-${String(reversalNumber).padStart(4, '0')}` : ''}`,
          metadata: {
            number: invoice.number,
            total: invoice.total.toFixed(2),
            reversalNumber,
          },
        },
        tx,
      );
      return this.decorate(updated);
    });
  }

  async remove(organizationId: string, invoiceId: string, actorId?: string) {
    const invoice = await this.get(organizationId, invoiceId);
    if (invoice.status !== InvoiceStatus.DRAFT) {
      throw new BadRequestException('Only draft invoices can be deleted');
    }
    return this.prisma.$transaction(async (tx) => {
      await tx.invoice.delete({ where: { id: invoiceId } });
      await this.audit.record(
        {
          organizationId,
          actorId,
          action: 'invoice.deleted',
          entityType: 'INVOICE',
          entityId: invoiceId,
          summary: `Deleted draft invoice ${formatDocNumber('INV', invoice.number)}`,
          metadata: { number: invoice.number, total: invoice.total.toFixed(2) },
        },
        tx,
      );
      return { removed: true };
    });
  }

  private async prepareLines(organizationId: string, lines: InvoiceLineDto[]) {
    const accountIds = [...new Set(lines.map((line) => line.accountId))];
    const accounts = await this.prisma.account.findMany({
      where: { id: { in: accountIds }, organizationId, isActive: true },
    });
    if (accounts.length !== accountIds.length) {
      throw new BadRequestException('One or more line accounts are invalid or inactive');
    }
    const invalid = accounts.find((account) => account.type !== AccountType.REVENUE);
    if (invalid) {
      throw new BadRequestException(
        `Account ${invalid.code} must be a revenue account on an invoice`,
      );
    }

    let subtotal = new Prisma.Decimal(0);
    const prepared = lines.map((line, index) => {
      const quantity = new Prisma.Decimal(line.quantity);
      const unitPrice = new Prisma.Decimal(line.unitPrice);
      const amount = quantity.times(unitPrice).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
      if (amount.isZero()) {
        throw new BadRequestException('Each invoice line must have a non-zero amount');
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

  private async assertCustomer(organizationId: string, contactId: string) {
    const contact = await this.prisma.contact.findFirst({
      where: { id: contactId, organizationId },
    });
    if (!contact) throw new BadRequestException('Customer not found');
    if (!contact.isActive) throw new BadRequestException('Customer is inactive');
    if (contact.type !== ContactType.CUSTOMER && contact.type !== ContactType.BOTH) {
      throw new BadRequestException('That contact is not a customer');
    }
  }

  private assertDates(issueDate: string, dueDate: string) {
    if (toDateOnly(dueDate).getTime() < toDateOnly(issueDate).getTime()) {
      throw new BadRequestException('Due date cannot be before the issue date');
    }
  }

  private decorate<
    T extends {
      total: Prisma.Decimal;
      dueDate: Date;
      status: InvoiceStatus;
      payments: { amount: Prisma.Decimal; voidedAt: Date | null }[];
    },
  >(invoice: T) {
    const paid = invoice.payments
      .filter((payment) => !payment.voidedAt)
      .reduce((sum, payment) => sum.plus(payment.amount), new Prisma.Decimal(0));
    const balance = invoice.total.minus(paid);
    const isOverdue =
      (invoice.status === InvoiceStatus.SENT || invoice.status === InvoiceStatus.PARTIALLY_PAID) &&
      invoice.dueDate.getTime() < todayDateOnly().getTime();

    return {
      ...invoice,
      amountPaid: paid.toFixed(2),
      balance: balance.toFixed(2),
      isOverdue,
    };
  }
}
