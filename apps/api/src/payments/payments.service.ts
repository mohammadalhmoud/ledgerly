import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  BillStatus,
  EntryStatus,
  InvoiceStatus,
  JournalSource,
  PaymentDirection,
  PaymentMethod,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { LedgerService } from '../ledger/ledger.service';
import { formatDocNumber, nextNumber, toDateOnly } from '../common/utils';
import { RecordPaymentDto } from './dto/record-payment.dto';

@Injectable()
export class PaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly ledger: LedgerService,
  ) {}

  async recordForInvoice(
    organizationId: string,
    invoiceId: string,
    dto: RecordPaymentDto,
    actorId?: string,
  ) {
    const invoice = await this.prisma.invoice.findFirst({
      where: { id: invoiceId, organizationId },
      include: {
        contact: { select: { name: true } },
        payments: { where: { voidedAt: null }, select: { amount: true } },
      },
    });
    if (!invoice) throw new NotFoundException('Invoice not found');
    if (invoice.status !== InvoiceStatus.SENT && invoice.status !== InvoiceStatus.PARTIALLY_PAID) {
      throw new BadRequestException('Only sent invoices can receive payments');
    }

    const settings = await this.prisma.organizationSettings.findUnique({
      where: { organizationId },
      include: { defaultArAccount: true },
    });
    if (!settings?.defaultArAccount || !settings.defaultArAccount.isActive) {
      throw new BadRequestException(
        'Set an active default Accounts Receivable account in Settings before recording payments.',
      );
    }

    const paid = this.sum(invoice.payments);
    const balance = invoice.total.minus(paid);
    const amount = new Prisma.Decimal(dto.amount);
    if (amount.greaterThan(balance)) {
      throw new BadRequestException(
        `Payment exceeds the outstanding balance of ${balance.toFixed(2)}.`,
      );
    }

    const account = await this.assertCashAccount(organizationId, dto.accountId);
    const docNumber = formatDocNumber('INV', invoice.number);

    return this.prisma.$transaction(async (tx) => {
      await this.ledger.assertPeriodOpen(organizationId, dto.date, tx);
      const paymentNumber = await nextNumber(tx, organizationId, 'payment');
      const paymentLabel = formatDocNumber('PMT', paymentNumber);
      const payment = await tx.payment.create({
        data: {
          organizationId,
          number: paymentNumber,
          direction: PaymentDirection.RECEIPT,
          method: dto.method ?? PaymentMethod.BANK_TRANSFER,
          date: toDateOnly(dto.date),
          amount,
          reference: dto.reference?.trim(),
          memo: dto.memo?.trim(),
          invoiceId,
          accountId: account.id,
        },
      });

      const journalNumber = await nextNumber(tx, organizationId, 'journal');
      await tx.journalEntry.create({
        data: {
          organizationId,
          number: journalNumber,
          date: toDateOnly(dto.date),
          memo: `Receipt ${paymentLabel} · Invoice ${docNumber} · ${invoice.contact.name}`,
          status: EntryStatus.POSTED,
          source: JournalSource.PAYMENT,
          postedAt: new Date(),
          paymentId: payment.id,
          lines: {
            create: [
              {
                accountId: account.id,
                description: `Receipt for ${docNumber}`,
                debit: amount,
                credit: new Prisma.Decimal(0),
              },
              {
                accountId: settings.defaultArAccountId!,
                description: `Receipt for ${docNumber}`,
                debit: new Prisma.Decimal(0),
                credit: amount,
              },
            ],
          },
        },
      });

      const newPaid = paid.plus(amount);
      await tx.invoice.update({
        where: { id: invoiceId },
        data: {
          status: newPaid.greaterThanOrEqualTo(invoice.total)
            ? InvoiceStatus.PAID
            : InvoiceStatus.PARTIALLY_PAID,
        },
      });

      await this.audit.record(
        {
          organizationId,
          actorId,
          action: 'payment.recorded',
          entityType: 'PAYMENT',
          entityId: payment.id,
          summary: `Recorded receipt ${paymentLabel} for invoice ${docNumber}`,
          metadata: {
            amount: amount.toFixed(2),
            direction: PaymentDirection.RECEIPT,
            invoiceId,
            invoiceNumber: invoice.number,
            accountId: account.id,
          },
        },
        tx,
      );

      return tx.payment.findUnique({
        where: { id: payment.id },
        include: { journalEntry: { select: { id: true, number: true, status: true } } },
      });
    });
  }

  async recordForBill(
    organizationId: string,
    billId: string,
    dto: RecordPaymentDto,
    actorId?: string,
  ) {
    const bill = await this.prisma.bill.findFirst({
      where: { id: billId, organizationId },
      include: {
        contact: { select: { name: true } },
        payments: { where: { voidedAt: null }, select: { amount: true } },
      },
    });
    if (!bill) throw new NotFoundException('Bill not found');
    if (bill.status !== BillStatus.RECEIVED && bill.status !== BillStatus.PARTIALLY_PAID) {
      throw new BadRequestException('Only received bills can be paid');
    }

    const settings = await this.prisma.organizationSettings.findUnique({
      where: { organizationId },
      include: { defaultApAccount: true },
    });
    if (!settings?.defaultApAccount || !settings.defaultApAccount.isActive) {
      throw new BadRequestException(
        'Set an active default Accounts Payable account in Settings before paying bills.',
      );
    }

    const paid = this.sum(bill.payments);
    const balance = bill.total.minus(paid);
    const amount = new Prisma.Decimal(dto.amount);
    if (amount.greaterThan(balance)) {
      throw new BadRequestException(
        `Payment exceeds the outstanding balance of ${balance.toFixed(2)}.`,
      );
    }

    const account = await this.assertCashAccount(organizationId, dto.accountId);
    const docNumber = formatDocNumber('BILL', bill.number);

    return this.prisma.$transaction(async (tx) => {
      await this.ledger.assertPeriodOpen(organizationId, dto.date, tx);
      const paymentNumber = await nextNumber(tx, organizationId, 'payment');
      const paymentLabel = formatDocNumber('PMT', paymentNumber);
      const payment = await tx.payment.create({
        data: {
          organizationId,
          number: paymentNumber,
          direction: PaymentDirection.DISBURSEMENT,
          method: dto.method ?? PaymentMethod.BANK_TRANSFER,
          date: toDateOnly(dto.date),
          amount,
          reference: dto.reference?.trim(),
          memo: dto.memo?.trim(),
          billId,
          accountId: account.id,
        },
      });

      const journalNumber = await nextNumber(tx, organizationId, 'journal');
      await tx.journalEntry.create({
        data: {
          organizationId,
          number: journalNumber,
          date: toDateOnly(dto.date),
          memo: `Payment ${paymentLabel} · Bill ${docNumber} · ${bill.contact.name}`,
          status: EntryStatus.POSTED,
          source: JournalSource.PAYMENT,
          postedAt: new Date(),
          paymentId: payment.id,
          lines: {
            create: [
              {
                accountId: settings.defaultApAccountId!,
                description: `Payment for ${docNumber}`,
                debit: amount,
                credit: new Prisma.Decimal(0),
              },
              {
                accountId: account.id,
                description: `Payment for ${docNumber}`,
                debit: new Prisma.Decimal(0),
                credit: amount,
              },
            ],
          },
        },
      });

      const newPaid = paid.plus(amount);
      await tx.bill.update({
        where: { id: billId },
        data: {
          status: newPaid.greaterThanOrEqualTo(bill.total)
            ? BillStatus.PAID
            : BillStatus.PARTIALLY_PAID,
        },
      });

      await this.audit.record(
        {
          organizationId,
          actorId,
          action: 'payment.recorded',
          entityType: 'PAYMENT',
          entityId: payment.id,
          summary: `Recorded payment ${paymentLabel} for bill ${docNumber}`,
          metadata: {
            amount: amount.toFixed(2),
            direction: PaymentDirection.DISBURSEMENT,
            billId,
            billNumber: bill.number,
            accountId: account.id,
          },
        },
        tx,
      );

      return tx.payment.findUnique({
        where: { id: payment.id },
        include: { journalEntry: { select: { id: true, number: true, status: true } } },
      });
    });
  }

  async list(organizationId: string) {
    return this.prisma.payment.findMany({
      where: { organizationId },
      include: {
        invoice: { select: { id: true, number: true, contact: { select: { name: true } } } },
        bill: { select: { id: true, number: true, contact: { select: { name: true } } } },
        account: { select: { id: true, code: true, name: true } },
      },
      orderBy: [{ date: 'desc' }, { number: 'desc' }],
      take: 100,
    });
  }

  async void(organizationId: string, paymentId: string, actorId?: string) {
    const payment = await this.prisma.payment.findFirst({
      where: { id: paymentId, organizationId },
      include: { invoice: true, bill: true, journalEntry: true },
    });
    if (!payment) throw new NotFoundException('Payment not found');
    if (payment.voidedAt) throw new BadRequestException('This payment is already void');

    const paymentLabel = formatDocNumber('PMT', payment.number);

    return this.prisma.$transaction(async (tx) => {
      let reversalNumber: number | null = null;
      if (payment.journalEntry) {
        const reversal = await this.ledger.createReversal(tx, {
          organizationId,
          entryId: payment.journalEntry.id,
          actorId,
          memo: `Reversal of payment ${paymentLabel}`,
        });
        reversalNumber = reversal.number;
      }

      await tx.payment.update({
        where: { id: paymentId },
        data: { voidedAt: new Date() },
      });

      if (payment.invoice && payment.invoice.status !== InvoiceStatus.VOID) {
        const remaining = await tx.payment.aggregate({
          where: { invoiceId: payment.invoiceId!, voidedAt: null },
          _sum: { amount: true },
        });
        const paid = remaining._sum.amount ?? new Prisma.Decimal(0);
        await tx.invoice.update({
          where: { id: payment.invoiceId! },
          data: {
            status: paid.greaterThanOrEqualTo(payment.invoice.total)
              ? InvoiceStatus.PAID
              : paid.greaterThan(0)
                ? InvoiceStatus.PARTIALLY_PAID
                : InvoiceStatus.SENT,
          },
        });
      }

      if (payment.bill && payment.bill.status !== BillStatus.VOID) {
        const remaining = await tx.payment.aggregate({
          where: { billId: payment.billId!, voidedAt: null },
          _sum: { amount: true },
        });
        const paid = remaining._sum.amount ?? new Prisma.Decimal(0);
        await tx.bill.update({
          where: { id: payment.billId! },
          data: {
            status: paid.greaterThanOrEqualTo(payment.bill.total)
              ? BillStatus.PAID
              : paid.greaterThan(0)
                ? BillStatus.PARTIALLY_PAID
                : BillStatus.RECEIVED,
          },
        });
      }

      await this.audit.record(
        {
          organizationId,
          actorId,
          action: 'payment.voided',
          entityType: 'PAYMENT',
          entityId: paymentId,
          summary: `Voided payment ${paymentLabel}${reversalNumber ? ` with reversal JE-${String(reversalNumber).padStart(4, '0')}` : ''}`,
          metadata: {
            amount: payment.amount.toFixed(2),
            direction: payment.direction,
            invoiceId: payment.invoiceId,
            billId: payment.billId,
            reversalNumber,
          },
        },
        tx,
      );

      return { voided: true };
    });
  }

  private sum(payments: { amount: Prisma.Decimal }[]) {
    return payments.reduce((sum, payment) => sum.plus(payment.amount), new Prisma.Decimal(0));
  }

  private async assertCashAccount(organizationId: string, accountId: string) {
    const account = await this.prisma.account.findFirst({
      where: { id: accountId, organizationId, isActive: true },
    });
    if (!account) throw new BadRequestException('Payment account not found or inactive');
    if (account.type !== 'ASSET') {
      throw new BadRequestException('Payments must use an asset (cash or bank) account');
    }
    return account;
  }
}
