import { Injectable } from '@nestjs/common';
import { AccountType, BillStatus, EntryStatus, InvoiceStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { todayDateOnly } from '../common/utils';

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async get(organizationId: string) {
    const now = todayDateOnly();
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const seriesStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1));

    const [
      organization,
      cashLines,
      invoices,
      bills,
      monthLines,
      seriesLines,
      recentInvoices,
      recentEntries,
    ] = await Promise.all([
      this.prisma.organization.findUnique({ where: { id: organizationId } }),
      this.prisma.journalLine.findMany({
        where: {
          account: { organizationId, isCashAccount: true },
          journalEntry: { organizationId, status: EntryStatus.POSTED, date: { lte: now } },
        },
        select: { debit: true, credit: true },
      }),
      this.prisma.invoice.findMany({
        where: {
          organizationId,
          status: { in: [InvoiceStatus.SENT, InvoiceStatus.PARTIALLY_PAID] },
        },
        include: { payments: { where: { voidedAt: null }, select: { amount: true } } },
      }),
      this.prisma.bill.findMany({
        where: {
          organizationId,
          status: { in: [BillStatus.RECEIVED, BillStatus.PARTIALLY_PAID] },
        },
        include: { payments: { where: { voidedAt: null }, select: { amount: true } } },
      }),
      this.prisma.journalLine.findMany({
        where: {
          journalEntry: {
            organizationId,
            status: EntryStatus.POSTED,
            date: { gte: monthStart, lte: now },
          },
        },
        include: { account: { select: { type: true } } },
      }),
      this.prisma.journalLine.findMany({
        where: {
          journalEntry: {
            organizationId,
            status: EntryStatus.POSTED,
            date: { gte: seriesStart, lte: now },
          },
        },
        include: {
          account: { select: { type: true } },
          journalEntry: { select: { date: true } },
        },
      }),
      this.prisma.invoice.findMany({
        where: { organizationId },
        include: {
          contact: { select: { name: true } },
          payments: { where: { voidedAt: null }, select: { amount: true } },
        },
        orderBy: [{ issueDate: 'desc' }, { number: 'desc' }],
        take: 5,
      }),
      this.prisma.journalEntry.findMany({
        where: { organizationId },
        include: { lines: { select: { debit: true } } },
        orderBy: [{ date: 'desc' }, { number: 'desc' }],
        take: 5,
      }),
    ]);

    const cashBalance = cashLines.reduce(
      (sum, line) => sum.plus(line.debit).minus(line.credit),
      new Prisma.Decimal(0),
    );

    const invoiceBalances = invoices.map((invoice) => {
      const paid = invoice.payments.reduce(
        (sum, payment) => sum.plus(payment.amount),
        new Prisma.Decimal(0),
      );
      return { invoice, balance: invoice.total.minus(paid) };
    });
    const receivable = invoiceBalances.reduce(
      (sum, row) => sum.plus(row.balance),
      new Prisma.Decimal(0),
    );

    const payable = bills.reduce((sum, bill) => {
      const paid = bill.payments.reduce(
        (acc, payment) => acc.plus(payment.amount),
        new Prisma.Decimal(0),
      );
      return sum.plus(bill.total.minus(paid));
    }, new Prisma.Decimal(0));

    const overdue = invoiceBalances.filter(
      ({ invoice, balance }) => invoice.dueDate.getTime() < now.getTime() && balance.greaterThan(0),
    );
    const overdueTotal = overdue.reduce((sum, row) => sum.plus(row.balance), new Prisma.Decimal(0));

    const monthRevenue = monthLines
      .filter((line) => line.account.type === AccountType.REVENUE)
      .reduce((sum, line) => sum.plus(line.credit).minus(line.debit), new Prisma.Decimal(0));
    const monthExpenses = monthLines
      .filter((line) => line.account.type === AccountType.EXPENSE)
      .reduce((sum, line) => sum.plus(line.debit).minus(line.credit), new Prisma.Decimal(0));

    const months: { month: string; revenue: Prisma.Decimal; expenses: Prisma.Decimal }[] = [];
    for (let index = 0; index < 6; index += 1) {
      const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5 + index, 1));
      months.push({
        month: date.toISOString().slice(0, 7),
        revenue: new Prisma.Decimal(0),
        expenses: new Prisma.Decimal(0),
      });
    }
    const monthByKey = new Map(months.map((row) => [row.month, row]));
    for (const line of seriesLines) {
      const key = line.journalEntry.date.toISOString().slice(0, 7);
      const row = monthByKey.get(key);
      if (!row) continue;
      if (line.account.type === AccountType.REVENUE) {
        row.revenue = row.revenue.plus(line.credit).minus(line.debit);
      } else if (line.account.type === AccountType.EXPENSE) {
        row.expenses = row.expenses.plus(line.debit).minus(line.credit);
      }
    }

    return {
      currency: organization?.currency ?? 'USD',
      asOf: now.toISOString().slice(0, 10),
      cashBalance: cashBalance.toFixed(2),
      accountsReceivable: receivable.toFixed(2),
      accountsPayable: payable.toFixed(2),
      revenueThisMonth: monthRevenue.toFixed(2),
      expensesThisMonth: monthExpenses.toFixed(2),
      netIncomeThisMonth: monthRevenue.minus(monthExpenses).toFixed(2),
      overdueInvoices: {
        count: overdue.length,
        total: overdueTotal.toFixed(2),
      },
      monthly: months.map((row) => ({
        month: row.month,
        revenue: row.revenue.toFixed(2),
        expenses: row.expenses.toFixed(2),
      })),
      recentInvoices: recentInvoices.map((invoice) => {
        const paid = invoice.payments.reduce(
          (sum, payment) => sum.plus(payment.amount),
          new Prisma.Decimal(0),
        );
        return {
          id: invoice.id,
          number: invoice.number,
          contactName: invoice.contact.name,
          issueDate: invoice.issueDate.toISOString().slice(0, 10),
          dueDate: invoice.dueDate.toISOString().slice(0, 10),
          total: invoice.total.toFixed(2),
          balance: invoice.total.minus(paid).toFixed(2),
          status: invoice.status,
        };
      }),
      recentEntries: recentEntries.map((entry) => ({
        id: entry.id,
        number: entry.number,
        date: entry.date.toISOString().slice(0, 10),
        memo: entry.memo,
        status: entry.status,
        totalDebit: entry.lines
          .reduce((sum, line) => sum.plus(line.debit), new Prisma.Decimal(0))
          .toFixed(2),
      })),
    };
  }
}
