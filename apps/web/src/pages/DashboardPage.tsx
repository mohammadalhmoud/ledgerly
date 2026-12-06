import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CircleDollarSign,
  FileText,
  Plus,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../lib/api';
import { formatCompactMoney, formatDate, formatDocNumber, formatMonth } from '../lib/format';
import type { DashboardData } from '../lib/types';
import { useOrg } from '../context/OrgContext';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { StatusBadge } from '../components/ui/badge';
import { EmptyState, Money, PageHeader, Skeleton, StatCard } from '../components/ui/misc';
import { Table, TBody, TD, TH, THead, TR } from '../components/ui/table';

export function DashboardPage() {
  const { org, canWrite } = useOrg();
  const currency = org.currency;
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['dashboard', org.id],
    queryFn: () => api<DashboardData>(`/organizations/${org.id}/dashboard`),
  });

  if (isLoading) {
    return (
      <div>
        <PageHeader title="Dashboard" description="Loading your latest numbers…" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-[118px]" />
          ))}
        </div>
        <div className="mt-4 grid gap-4 lg:grid-cols-3">
          <Skeleton className="h-80 lg:col-span-2" />
          <Skeleton className="h-80" />
        </div>
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div>
        <PageHeader title="Dashboard" />
        <Card>
          <EmptyState
            title="Could not load the dashboard"
            description="Check that the API is running and try again."
            action={<Button onClick={() => refetch()}>Try again</Button>}
          />
        </Card>
      </div>
    );
  }

  const chartData = data.monthly.map((row) => ({
    month: formatMonth(row.month),
    revenue: Number(row.revenue),
    expenses: Number(row.expenses),
  }));

  return (
    <div>
      <PageHeader
        title="Dashboard"
        description={`A clear view of ${org.name} as of ${formatDate(data.asOf)}.`}
        actions={
          <>
            <Link to={`/app/${org.id}/reports`}>
              <Button variant="secondary">
                <TrendingUp className="h-4 w-4" /> Reports
              </Button>
            </Link>
            {canWrite ? (
              <Link to={`/app/${org.id}/invoices/new`}>
                <Button>
                  <Plus className="h-4 w-4" /> New invoice
                </Button>
              </Link>
            ) : null}
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Cash balance"
          value={<Money value={data.cashBalance} currency={currency} />}
          icon={<Wallet className="h-4 w-4" />}
          tone="brand"
          hint="Cash and bank accounts"
        />
        <StatCard
          label="Accounts receivable"
          value={<Money value={data.accountsReceivable} currency={currency} />}
          icon={<ArrowDownLeft className="h-4 w-4" />}
          tone="blue"
          hint={
            data.overdueInvoices.count > 0 ? (
              <span className="text-amber-700">
                {data.overdueInvoices.count} overdue ·{' '}
                {formatCompactMoney(data.overdueInvoices.total, currency)}
              </span>
            ) : (
              'All invoices are current'
            )
          }
        />
        <StatCard
          label="Accounts payable"
          value={<Money value={data.accountsPayable} currency={currency} />}
          icon={<ArrowUpRight className="h-4 w-4" />}
          tone="amber"
          hint="Bills awaiting payment"
        />
        <StatCard
          label="Net income · this month"
          value={<Money value={data.netIncomeThisMonth} currency={currency} />}
          icon={<CircleDollarSign className="h-4 w-4" />}
          tone="brand"
          hint={
            <span>
              {formatCompactMoney(data.revenueThisMonth, currency)} revenue ·{' '}
              {formatCompactMoney(data.expensesThisMonth, currency)} expenses
            </span>
          }
        />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Revenue vs expenses</CardTitle>
              <p className="mt-1 text-xs text-ink-400">Posted activity over the last six months</p>
            </div>
            <div className="flex items-center gap-4 text-[11px] text-ink-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-brand-500" /> Revenue
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-line" /> Expenses
              </span>
            </div>
          </CardHeader>
          <CardContent>
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={chartData}
                  barGap={4}
                  margin={{ top: 8, right: 4, left: -12, bottom: 0 }}
                >
                  <CartesianGrid vertical={false} stroke="#ece8de" strokeDasharray="3 3" />
                  <XAxis
                    dataKey="month"
                    tickLine={false}
                    axisLine={false}
                    tick={{ fontSize: 11, fill: '#6f857a' }}
                    dy={8}
                  />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    tick={{ fontSize: 11, fill: '#9aa9a1' }}
                    tickFormatter={(value) => formatCompactMoney(value, currency)}
                    width={64}
                  />
                  <Tooltip
                    cursor={{ fill: '#f7f5ef' }}
                    formatter={(value, name) => [
                      formatCompactMoney(Number(value), currency),
                      name === 'revenue' ? 'Revenue' : 'Expenses',
                    ]}
                    contentStyle={{
                      borderRadius: 10,
                      border: '1px solid #e4dfd2',
                      fontSize: 12,
                      boxShadow: '0 12px 30px -18px rgba(13,31,23,0.35)',
                    }}
                  />
                  <Bar dataKey="revenue" fill="#0b8059" radius={[4, 4, 0, 0]} maxBarSize={26} />
                  <Bar dataKey="expenses" fill="#dcd6c8" radius={[4, 4, 0, 0]} maxBarSize={26} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>This month</CardTitle>
            <span className="text-[11px] text-ink-400">{formatDate(data.asOf)}</span>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-ink-500">Revenue</span>
                <Money value={data.revenueThisMonth} currency={currency} className="font-medium" />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-ink-500">Expenses</span>
                <Money value={data.expensesThisMonth} currency={currency} className="font-medium" />
              </div>
              <div className="flex items-center justify-between border-t border-line-soft pt-3">
                <span className="font-medium text-ink-700">Net income</span>
                <Money
                  value={data.netIncomeThisMonth}
                  currency={currency}
                  className="font-display text-lg text-brand-700"
                />
              </div>
            </div>

            <div className="rounded-lg bg-paper px-3.5 py-3">
              <div className="flex items-start gap-2.5">
                <span className="mt-0.5 flex h-6 w-6 items-center justify-center rounded-md bg-amber-100 text-amber-700">
                  <FileText className="h-3.5 w-3.5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium text-ink-700">
                    {data.overdueInvoices.count > 0
                      ? `${data.overdueInvoices.count} overdue invoice${
                          data.overdueInvoices.count === 1 ? '' : 's'
                        }`
                      : 'Nothing overdue'}
                  </p>
                  <p className="mt-0.5 text-[11px] text-ink-400">
                    {data.overdueInvoices.count > 0
                      ? `${formatCompactMoney(data.overdueInvoices.total, currency)} outstanding`
                      : 'Every customer is on time.'}
                  </p>
                </div>
              </div>
              {data.overdueInvoices.count > 0 ? (
                <Link
                  to={`/app/${org.id}/invoices`}
                  className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-brand-700 hover:underline"
                >
                  Review invoices <ArrowRight className="h-3 w-3" />
                </Link>
              ) : null}
            </div>

            <Link to={`/app/${org.id}/reports`}>
              <Button variant="secondary" className="w-full">
                <BookOpen className="h-4 w-4" /> Open reports
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Recent invoices</CardTitle>
              <p className="mt-1 text-xs text-ink-400">Latest customer documents</p>
            </div>
            <Link
              to={`/app/${org.id}/invoices`}
              className="inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:underline"
            >
              View all <ArrowRight className="h-3 w-3" />
            </Link>
          </CardHeader>
          <CardContent className="px-0 pb-0">
            {data.recentInvoices.length === 0 ? (
              <EmptyState
                icon={<FileText className="h-5 w-5" />}
                title="No invoices yet"
                description="Create your first invoice to start tracking receivables."
                action={
                  canWrite ? (
                    <Link to={`/app/${org.id}/invoices/new`}>
                      <Button size="sm">New invoice</Button>
                    </Link>
                  ) : undefined
                }
              />
            ) : (
              <Table>
                <THead>
                  <TR>
                    <TH className="pl-5">Invoice</TH>
                    <TH>Customer</TH>
                    <TH>Status</TH>
                    <TH className="text-right">Total</TH>
                    <TH className="pr-5 text-right">Balance</TH>
                  </TR>
                </THead>
                <TBody>
                  {data.recentInvoices.map((invoice) => (
                    <TR key={invoice.id} className="hover:bg-paper/60">
                      <TD className="pl-5">
                        <Link
                          to={`/app/${org.id}/invoices/${invoice.id}`}
                          className="font-medium text-ink-900 hover:text-brand-700"
                        >
                          {formatDocNumber('INV', invoice.number)}
                        </Link>
                        <p className="mt-0.5 text-[11px] text-ink-400">
                          {formatDate(invoice.issueDate)}
                        </p>
                      </TD>
                      <TD className="text-ink-600">{invoice.contactName}</TD>
                      <TD>
                        <StatusBadge status={invoice.status} />
                      </TD>
                      <TD className="text-right">
                        <Money value={invoice.total} currency={currency} />
                      </TD>
                      <TD className="pr-5 text-right font-medium">
                        <Money value={invoice.balance} currency={currency} />
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Recent journal entries</CardTitle>
              <p className="mt-1 text-xs text-ink-400">Every posting, in order</p>
            </div>
            <Link
              to={`/app/${org.id}/journal`}
              className="text-xs font-medium text-brand-700 hover:underline"
            >
              View all
            </Link>
          </CardHeader>
          <CardContent className="space-y-1 px-3">
            {data.recentEntries.length === 0 ? (
              <p className="px-2 py-6 text-center text-xs text-ink-400">No entries yet.</p>
            ) : (
              data.recentEntries.map((entry) => (
                <Link
                  key={entry.id}
                  to={`/app/${org.id}/journal/${entry.id}`}
                  className="flex items-start gap-3 rounded-lg px-2 py-2.5 transition hover:bg-paper"
                >
                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-paper-deep text-ink-400">
                    <BookOpen className="h-3.5 w-3.5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="text-xs font-medium text-ink-800">
                        JE-{String(entry.number).padStart(4, '0')}
                      </span>
                      <StatusBadge status={entry.status} />
                    </span>
                    <span className="mt-0.5 block truncate text-[11px] text-ink-400">
                      {entry.memo ?? 'No memo'} · {formatDate(entry.date)}
                    </span>
                  </span>
                  <Money
                    value={entry.totalDebit}
                    currency={currency}
                    className="mt-0.5 text-[11px] text-ink-500"
                  />
                </Link>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
