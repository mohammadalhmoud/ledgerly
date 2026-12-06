import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { AccountType, EntryStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { toDateOnly, todayDateOnly } from '../common/utils';
import { BalanceSheetQuery, GeneralLedgerQuery, ReportRangeQuery } from './dto/report.query';

interface Totals {
  debit: Prisma.Decimal;
  credit: Prisma.Decimal;
}

interface AccountRow {
  id: string;
  code: string;
  name: string;
  type: AccountType;
  debit: Prisma.Decimal;
  credit: Prisma.Decimal;
}

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  async profitAndLoss(organizationId: string, query: ReportRangeQuery) {
    const { from, to } = this.resolveRange(query);
    const rows = await this.accountTotals(organizationId, { gte: from, lte: to });

    const revenue = rows
      .filter((row) => row.type === AccountType.REVENUE)
      .map((row) => ({
        accountId: row.id,
        code: row.code,
        name: row.name,
        amount: row.credit.minus(row.debit).toFixed(2),
      }))
      .filter((row) => Number(row.amount) !== 0);

    const expenses = rows
      .filter((row) => row.type === AccountType.EXPENSE)
      .map((row) => ({
        accountId: row.id,
        code: row.code,
        name: row.name,
        amount: row.debit.minus(row.credit).toFixed(2),
      }))
      .filter((row) => Number(row.amount) !== 0);

    const totalRevenue = revenue.reduce((sum, row) => sum.plus(row.amount), new Prisma.Decimal(0));
    const totalExpenses = expenses.reduce(
      (sum, row) => sum.plus(row.amount),
      new Prisma.Decimal(0),
    );

    return {
      from: from.toISOString().slice(0, 10),
      to: to.toISOString().slice(0, 10),
      revenue,
      expenses,
      totalRevenue: totalRevenue.toFixed(2),
      totalExpenses: totalExpenses.toFixed(2),
      netIncome: totalRevenue.minus(totalExpenses).toFixed(2),
    };
  }

  async balanceSheet(organizationId: string, query: BalanceSheetQuery) {
    const asOf = query.asOf ? toDateOnly(query.asOf) : todayDateOnly();
    const rows = await this.accountTotals(organizationId, { lte: asOf });

    const assetRows = rows
      .filter((row) => row.type === AccountType.ASSET)
      .map((row) => this.balanceRow(row))
      .filter((row) => Number(row.balance) !== 0);
    const liabilityRows = rows
      .filter((row) => row.type === AccountType.LIABILITY)
      .map((row) => this.balanceRow(row))
      .filter((row) => Number(row.balance) !== 0);
    const equityRows = rows
      .filter((row) => row.type === AccountType.EQUITY)
      .map((row) => this.balanceRow(row))
      .filter((row) => Number(row.balance) !== 0);

    const totalAssets = this.sum(assetRows.map((row) => row.balance));
    const totalLiabilities = this.sum(liabilityRows.map((row) => row.balance));
    const totalEquity = this.sum(equityRows.map((row) => row.balance));

    const revenue = rows
      .filter((row) => row.type === AccountType.REVENUE)
      .reduce((sum, row) => sum.plus(row.credit.minus(row.debit)), new Prisma.Decimal(0));
    const expenses = rows
      .filter((row) => row.type === AccountType.EXPENSE)
      .reduce((sum, row) => sum.plus(row.debit.minus(row.credit)), new Prisma.Decimal(0));
    const currentEarnings = revenue.minus(expenses);

    const totalLiabilitiesAndEquity = totalLiabilities.plus(totalEquity).plus(currentEarnings);

    return {
      asOf: asOf.toISOString().slice(0, 10),
      assets: assetRows,
      liabilities: liabilityRows,
      equity: equityRows,
      totalAssets: totalAssets.toFixed(2),
      totalLiabilities: totalLiabilities.toFixed(2),
      totalEquity: totalEquity.toFixed(2),
      currentEarnings: currentEarnings.toFixed(2),
      totalLiabilitiesAndEquity: totalLiabilitiesAndEquity.toFixed(2),
      balanced: totalAssets.equals(totalLiabilitiesAndEquity),
    };
  }

  async trialBalance(organizationId: string, query: ReportRangeQuery) {
    const { from, to } = this.resolveRange(query);
    const rows = await this.accountTotals(organizationId, { gte: from, lte: to });
    const filtered = rows.filter((row) => !row.debit.isZero() || !row.credit.isZero());

    const totalDebit = filtered.reduce((sum, row) => sum.plus(row.debit), new Prisma.Decimal(0));
    const totalCredit = filtered.reduce((sum, row) => sum.plus(row.credit), new Prisma.Decimal(0));

    return {
      from: from.toISOString().slice(0, 10),
      to: to.toISOString().slice(0, 10),
      rows: filtered.map((row) => ({
        accountId: row.id,
        code: row.code,
        name: row.name,
        type: row.type,
        debit: row.debit.toFixed(2),
        credit: row.credit.toFixed(2),
        balance: this.natural(row.type, row.debit, row.credit).toFixed(2),
      })),
      totalDebit: totalDebit.toFixed(2),
      totalCredit: totalCredit.toFixed(2),
      balanced: totalDebit.equals(totalCredit),
    };
  }

  async generalLedger(organizationId: string, query: GeneralLedgerQuery) {
    const { from, to } = this.resolveRange(query);
    const account = await this.prisma.account.findFirst({
      where: { id: query.accountId, organizationId },
    });
    if (!account) throw new NotFoundException('Account not found');

    const [openingLines, lines] = await Promise.all([
      this.prisma.journalLine.findMany({
        where: {
          accountId: account.id,
          journalEntry: { organizationId, status: EntryStatus.POSTED, date: { lt: from } },
        },
        select: { debit: true, credit: true },
      }),
      this.prisma.journalLine.findMany({
        where: {
          accountId: account.id,
          journalEntry: {
            organizationId,
            status: EntryStatus.POSTED,
            date: { gte: from, lte: to },
          },
        },
        include: {
          journalEntry: {
            select: {
              id: true,
              number: true,
              date: true,
              memo: true,
              reference: true,
              source: true,
            },
          },
        },
        orderBy: [{ journalEntry: { date: 'asc' } }, { journalEntry: { number: 'asc' } }],
      }),
    ]);

    const opening = this.natural(
      account.type,
      openingLines.reduce((sum, line) => sum.plus(line.debit), new Prisma.Decimal(0)),
      openingLines.reduce((sum, line) => sum.plus(line.credit), new Prisma.Decimal(0)),
    );

    let running = opening;
    const ledgerLines = lines.map((line) => {
      const movement = this.natural(account.type, line.debit, line.credit);
      running = running.plus(movement);
      return {
        id: line.id,
        entryId: line.journalEntry.id,
        entryNumber: line.journalEntry.number,
        date: line.journalEntry.date.toISOString().slice(0, 10),
        memo: line.journalEntry.memo,
        reference: line.journalEntry.reference,
        description: line.description,
        debit: line.debit.toFixed(2),
        credit: line.credit.toFixed(2),
        balance: running.toFixed(2),
      };
    });

    const periodDebit = lines.reduce((sum, line) => sum.plus(line.debit), new Prisma.Decimal(0));
    const periodCredit = lines.reduce((sum, line) => sum.plus(line.credit), new Prisma.Decimal(0));

    return {
      account: {
        id: account.id,
        code: account.code,
        name: account.name,
        type: account.type,
      },
      from: from.toISOString().slice(0, 10),
      to: to.toISOString().slice(0, 10),
      openingBalance: opening.toFixed(2),
      closingBalance: running.toFixed(2),
      totalDebit: periodDebit.toFixed(2),
      totalCredit: periodCredit.toFixed(2),
      lines: ledgerLines,
    };
  }

  private async accountTotals(
    organizationId: string,
    date: { gte?: Date; lte?: Date },
  ): Promise<AccountRow[]> {
    const lines = await this.prisma.journalLine.findMany({
      where: {
        journalEntry: {
          organizationId,
          status: EntryStatus.POSTED,
          ...(date.gte || date.lte ? { date } : {}),
        },
      },
      include: { account: true },
    });

    const totals = new Map<string, Totals & { account: (typeof lines)[number]['account'] }>();
    for (const line of lines) {
      const current = totals.get(line.accountId);
      if (current) {
        current.debit = current.debit.plus(line.debit);
        current.credit = current.credit.plus(line.credit);
      } else {
        totals.set(line.accountId, {
          account: line.account,
          debit: line.debit,
          credit: line.credit,
        });
      }
    }

    return [...totals.values()]
      .map(({ account, debit, credit }) => ({
        id: account.id,
        code: account.code,
        name: account.name,
        type: account.type,
        debit,
        credit,
      }))
      .sort((a, b) => a.code.localeCompare(b.code));
  }

  private balanceRow(row: AccountRow) {
    return {
      accountId: row.id,
      code: row.code,
      name: row.name,
      balance: this.natural(row.type, row.debit, row.credit).toFixed(2),
    };
  }

  private natural(type: AccountType, debit: Prisma.Decimal, credit: Prisma.Decimal) {
    return type === AccountType.ASSET || type === AccountType.EXPENSE
      ? debit.minus(credit)
      : credit.minus(debit);
  }

  private sum(values: string[]) {
    return values.reduce((sum, value) => sum.plus(value), new Prisma.Decimal(0));
  }

  private resolveRange(query: ReportRangeQuery) {
    const now = todayDateOnly();
    const from = query.from
      ? toDateOnly(query.from)
      : new Date(Date.UTC(now.getUTCFullYear(), 0, 1));
    const to = query.to ? toDateOnly(query.to) : now;
    if (from.getTime() > to.getTime()) {
      throw new BadRequestException('The start date must be before the end date');
    }
    return { from, to };
  }
}
