import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BarChart3, CheckCircle2, Download, Printer, Scale } from 'lucide-react';
import { api, qs } from '../lib/api';
import { formatDate, formatMoney, startOfYearISO, todayISO } from '../lib/format';
import { accountTypeLabels } from '../lib/constants';
import type {
  Account,
  BalanceSheetReport,
  GeneralLedgerReport,
  ProfitLossReport,
  TrialBalanceReport,
} from '../lib/types';
import { useOrg } from '../context/OrgContext';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Badge } from '../components/ui/badge';
import { Field, Input, Select } from '../components/ui/input';
import { EmptyState, Money, PageHeader, Skeleton, Tabs } from '../components/ui/misc';
import { Table, TBody, TD, TH, THead, TR } from '../components/ui/table';

type ReportTab = 'profit-loss' | 'balance-sheet' | 'trial-balance' | 'general-ledger';

const tabs: { value: ReportTab; label: string }[] = [
  { value: 'profit-loss', label: 'Profit & loss' },
  { value: 'balance-sheet', label: 'Balance sheet' },
  { value: 'trial-balance', label: 'Trial balance' },
  { value: 'general-ledger', label: 'General ledger' },
];

export function ReportsPage() {
  const { org } = useOrg();
  const [tab, setTab] = useState<ReportTab>('profit-loss');
  const [from, setFrom] = useState(startOfYearISO());
  const [to, setTo] = useState(todayISO());

  return (
    <div>
      <PageHeader
        eyebrow="Reports"
        title="Financial reports"
        description="Every report is generated from the same posted journal entries."
        actions={
          <Button variant="secondary" onClick={() => window.print()} className="print-hidden">
            <Printer className="h-4 w-4" /> Print
          </Button>
        }
      />

      <div className="mb-4 print-hidden">
        <Tabs tabs={tabs} value={tab} onChange={setTab} />
      </div>

      {tab === 'general-ledger' ? (
        <GeneralLedgerReportView
          orgId={org.id}
          currency={org.currency}
          from={from}
          to={to}
          setFrom={setFrom}
          setTo={setTo}
        />
      ) : (
        <>
          <Card className="mb-4 print-hidden">
            <CardContent className="grid gap-3 pt-5 sm:grid-cols-2 lg:grid-cols-4">
              {tab === 'balance-sheet' ? (
                <Field label="As of">
                  <Input type="date" value={to} onChange={(event) => setTo(event.target.value)} />
                </Field>
              ) : (
                <>
                  <Field label="From">
                    <Input
                      type="date"
                      value={from}
                      onChange={(event) => setFrom(event.target.value)}
                    />
                  </Field>
                  <Field label="To">
                    <Input type="date" value={to} onChange={(event) => setTo(event.target.value)} />
                  </Field>
                </>
              )}
            </CardContent>
          </Card>

          {tab === 'profit-loss' ? (
            <ProfitLossView orgId={org.id} currency={org.currency} from={from} to={to} />
          ) : tab === 'balance-sheet' ? (
            <BalanceSheetView orgId={org.id} currency={org.currency} asOf={to} />
          ) : (
            <TrialBalanceView orgId={org.id} currency={org.currency} from={from} to={to} />
          )}
        </>
      )}
    </div>
  );
}

function ReportHeader({
  title,
  subtitle,
  currency,
  balanced,
}: {
  title: string;
  subtitle: string;
  currency: string;
  balanced?: boolean;
}) {
  return (
    <div className="flex flex-col gap-3 border-b border-line-soft pb-5 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-600">
          {currency}
        </p>
        <h2 className="mt-1 font-display text-2xl text-ink-900">{title}</h2>
        <p className="mt-1 text-xs text-ink-400">{subtitle}</p>
      </div>
      {balanced !== undefined ? (
        <Badge variant={balanced ? 'green' : 'red'} className="self-start">
          {balanced ? (
            <>
              <CheckCircle2 className="h-3 w-3" /> Balanced
            </>
          ) : (
            <>
              <Scale className="h-3 w-3" /> Out of balance
            </>
          )}
        </Badge>
      ) : null}
    </div>
  );
}

function ProfitLossView({
  orgId,
  currency,
  from,
  to,
}: {
  orgId: string;
  currency: string;
  from: string;
  to: string;
}) {
  const { data, isLoading } = useQuery({
    queryKey: ['report-pl', orgId, from, to],
    queryFn: () =>
      api<ProfitLossReport>(`/organizations/${orgId}/reports/profit-loss${qs({ from, to })}`),
  });

  if (isLoading) return <Skeleton className="h-[520px]" />;
  if (!data) return null;

  const netPositive = Number(data.netIncome) >= 0;

  return (
    <Card>
      <CardContent className="pt-6">
        <ReportHeader
          title="Profit & loss"
          subtitle={`${formatDate(data.from)} — ${formatDate(data.to)}`}
          currency={currency}
        />

        <div className="mt-6 space-y-7">
          <section>
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-400">
              Revenue
            </h3>
            <div className="mt-2 divide-y divide-line-soft">
              {data.revenue.length === 0 ? (
                <p className="py-3 text-sm text-ink-400">No revenue posted in this period.</p>
              ) : (
                data.revenue.map((row) => (
                  <div
                    key={row.accountId}
                    className="flex items-center justify-between py-2.5 text-sm"
                  >
                    <span className="text-ink-700">
                      <span className="mr-2 text-xs text-ink-300">{row.code}</span>
                      {row.name}
                    </span>
                    <Money value={row.amount} currency={currency} className="text-ink-900" />
                  </div>
                ))
              )}
            </div>
            <div className="mt-1 flex items-center justify-between border-t border-line pt-3 text-sm font-medium">
              <span className="text-ink-700">Total revenue</span>
              <Money value={data.totalRevenue} currency={currency} />
            </div>
          </section>

          <section>
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-400">
              Expenses
            </h3>
            <div className="mt-2 divide-y divide-line-soft">
              {data.expenses.length === 0 ? (
                <p className="py-3 text-sm text-ink-400">No expenses posted in this period.</p>
              ) : (
                data.expenses.map((row) => (
                  <div
                    key={row.accountId}
                    className="flex items-center justify-between py-2.5 text-sm"
                  >
                    <span className="text-ink-700">
                      <span className="mr-2 text-xs text-ink-300">{row.code}</span>
                      {row.name}
                    </span>
                    <Money value={row.amount} currency={currency} className="text-ink-900" />
                  </div>
                ))
              )}
            </div>
            <div className="mt-1 flex items-center justify-between border-t border-line pt-3 text-sm font-medium">
              <span className="text-ink-700">Total expenses</span>
              <Money value={data.totalExpenses} currency={currency} />
            </div>
          </section>

          <div
            className={`flex items-center justify-between rounded-xl px-5 py-4 ${
              netPositive ? 'bg-brand-600' : 'bg-red-600'
            }`}
          >
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/70">
                Net {netPositive ? 'income' : 'loss'}
              </p>
              <p className="mt-0.5 text-xs text-white/60">
                {formatDate(data.from)} — {formatDate(data.to)}
              </p>
            </div>
            <p className="font-display text-2xl text-white tabular-nums">
              {formatMoney(data.netIncome, currency)}
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function BalanceSheetView({
  orgId,
  currency,
  asOf,
}: {
  orgId: string;
  currency: string;
  asOf: string;
}) {
  const { data, isLoading } = useQuery({
    queryKey: ['report-bs', orgId, asOf],
    queryFn: () =>
      api<BalanceSheetReport>(`/organizations/${orgId}/reports/balance-sheet${qs({ asOf })}`),
  });

  if (isLoading) return <Skeleton className="h-[560px]" />;
  if (!data) return null;

  const Section = ({
    title,
    rows,
    total,
    totalLabel,
  }: {
    title: string;
    rows: { accountId: string; code: string; name: string; balance: string }[];
    total: string;
    totalLabel: string;
  }) => (
    <section>
      <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-400">
        {title}
      </h3>
      <div className="mt-2 divide-y divide-line-soft">
        {rows.length === 0 ? (
          <p className="py-3 text-sm text-ink-400">No balances.</p>
        ) : (
          rows.map((row) => (
            <div key={row.accountId} className="flex items-center justify-between py-2.5 text-sm">
              <span className="text-ink-700">
                <span className="mr-2 text-xs text-ink-300">{row.code}</span>
                {row.name}
              </span>
              <Money value={row.balance} currency={currency} className="text-ink-900" />
            </div>
          ))
        )}
      </div>
      <div className="mt-1 flex items-center justify-between border-t border-line pt-3 text-sm font-medium">
        <span className="text-ink-700">{totalLabel}</span>
        <Money value={total} currency={currency} />
      </div>
    </section>
  );

  return (
    <Card>
      <CardContent className="pt-6">
        <ReportHeader
          title="Balance sheet"
          subtitle={`As of ${formatDate(data.asOf)}`}
          currency={currency}
          balanced={data.balanced}
        />

        <div className="mt-6 grid gap-8 lg:grid-cols-2">
          <div className="space-y-7">
            <Section
              title="Assets"
              rows={data.assets}
              total={data.totalAssets}
              totalLabel="Total assets"
            />
          </div>

          <div className="space-y-7">
            <Section
              title="Liabilities"
              rows={data.liabilities}
              total={data.totalLiabilities}
              totalLabel="Total liabilities"
            />
            <div>
              <Section
                title="Equity"
                rows={data.equity}
                total={data.totalEquity}
                totalLabel="Total equity"
              />
              <div className="mt-2 flex items-center justify-between border-t border-line-soft py-2.5 text-sm">
                <span className="text-ink-700">Current period earnings</span>
                <Money value={data.currentEarnings} currency={currency} className="text-ink-900" />
              </div>
            </div>

            <div className="flex items-center justify-between rounded-xl bg-ink-950 px-5 py-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-paper/50">
                  Liabilities + equity
                </p>
                <p className="mt-0.5 text-xs text-paper/40">
                  Total assets {formatMoney(data.totalAssets, currency)}
                </p>
              </div>
              <p className="font-display text-xl text-paper tabular-nums">
                {formatMoney(data.totalLiabilitiesAndEquity, currency)}
              </p>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function TrialBalanceView({
  orgId,
  currency,
  from,
  to,
}: {
  orgId: string;
  currency: string;
  from: string;
  to: string;
}) {
  const { data, isLoading } = useQuery({
    queryKey: ['report-tb', orgId, from, to],
    queryFn: () =>
      api<TrialBalanceReport>(`/organizations/${orgId}/reports/trial-balance${qs({ from, to })}`),
  });

  if (isLoading) return <Skeleton className="h-[520px]" />;
  if (!data) return null;

  return (
    <Card>
      <CardContent className="pt-6">
        <ReportHeader
          title="Trial balance"
          subtitle={`${formatDate(data.from)} — ${formatDate(data.to)}`}
          currency={currency}
          balanced={data.balanced}
        />

        {data.rows.length === 0 ? (
          <EmptyState
            icon={<BarChart3 className="h-5 w-5" />}
            title="Nothing posted in this period"
            description="Adjust the date range or post a journal entry."
          />
        ) : (
          <div className="mt-6 overflow-hidden rounded-lg border border-line">
            <Table>
              <THead>
                <TR>
                  <TH className="pl-4">Code</TH>
                  <TH>Account</TH>
                  <TH>Type</TH>
                  <TH className="text-right">Debit</TH>
                  <TH className="text-right">Credit</TH>
                  <TH className="pr-4 text-right">Balance</TH>
                </TR>
              </THead>
              <TBody>
                {data.rows.map((row) => (
                  <TR key={row.accountId}>
                    <TD className="pl-4 text-xs text-ink-400 tabular-nums">{row.code}</TD>
                    <TD className="font-medium text-ink-800">{row.name}</TD>
                    <TD className="text-xs text-ink-400">{accountTypeLabels[row.type]}</TD>
                    <TD className="text-right tabular-nums">
                      {Number(row.debit) ? (
                        <Money value={row.debit} currency={currency} />
                      ) : (
                        <span className="text-ink-300">—</span>
                      )}
                    </TD>
                    <TD className="text-right tabular-nums">
                      {Number(row.credit) ? (
                        <Money value={row.credit} currency={currency} />
                      ) : (
                        <span className="text-ink-300">—</span>
                      )}
                    </TD>
                    <TD className="pr-4 text-right font-medium tabular-nums">
                      <Money value={row.balance} currency={currency} />
                    </TD>
                  </TR>
                ))}
              </TBody>
              <tfoot>
                <TR className="border-t border-line bg-paper/60">
                  <TD className="pl-4 font-medium text-ink-700" colSpan={3}>
                    Totals
                  </TD>
                  <TD className="text-right font-medium">
                    <Money value={data.totalDebit} currency={currency} />
                  </TD>
                  <TD className="text-right font-medium">
                    <Money value={data.totalCredit} currency={currency} />
                  </TD>
                  <TD className="pr-4" />
                </TR>
              </tfoot>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function GeneralLedgerReportView({
  orgId,
  currency,
  from,
  to,
  setFrom,
  setTo,
}: {
  orgId: string;
  currency: string;
  from: string;
  to: string;
  setFrom: (value: string) => void;
  setTo: (value: string) => void;
}) {
  const [accountId, setAccountId] = useState('');

  const { data: accounts = [] } = useQuery({
    queryKey: ['accounts', orgId],
    queryFn: () => api<Account[]>(`/organizations/${orgId}/accounts`),
  });

  const { data, isLoading } = useQuery({
    queryKey: ['report-gl', orgId, accountId, from, to],
    queryFn: () =>
      api<GeneralLedgerReport>(
        `/organizations/${orgId}/reports/general-ledger${qs({ accountId, from, to })}`,
      ),
    enabled: Boolean(accountId),
  });

  return (
    <div className="space-y-4">
      <Card className="print-hidden">
        <CardContent className="grid gap-3 pt-5 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Account" className="sm:col-span-2">
            <Select value={accountId} onChange={(event) => setAccountId(event.target.value)}>
              <option value="">Choose an account</option>
              {accounts
                .slice()
                .sort((a, b) => a.code.localeCompare(b.code))
                .map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.code} · {account.name}
                  </option>
                ))}
            </Select>
          </Field>
          <Field label="From">
            <Input type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
          </Field>
          <Field label="To">
            <Input type="date" value={to} onChange={(event) => setTo(event.target.value)} />
          </Field>
        </CardContent>
      </Card>

      {!accountId ? (
        <Card>
          <EmptyState
            icon={<Download className="h-5 w-5" />}
            title="Choose an account"
            description="Pick an account to see every posting and its running balance."
          />
        </Card>
      ) : isLoading ? (
        <Skeleton className="h-[480px]" />
      ) : data ? (
        <Card>
          <CardContent className="pt-6">
            <ReportHeader
              title={`${data.account.code} · ${data.account.name}`}
              subtitle={`${formatDate(data.from)} — ${formatDate(data.to)} · ${accountTypeLabels[data.account.type]}`}
              currency={currency}
            />

            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-line bg-paper/50 px-4 py-3">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-400">
                  Opening balance
                </p>
                <p className="mt-1 font-display text-lg text-ink-900 tabular-nums">
                  {formatMoney(data.openingBalance, currency)}
                </p>
              </div>
              <div className="rounded-lg border border-line bg-paper/50 px-4 py-3">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-400">
                  Debits / credits
                </p>
                <p className="mt-1 font-display text-lg text-ink-900 tabular-nums">
                  {formatMoney(data.totalDebit, currency)} /{' '}
                  {formatMoney(data.totalCredit, currency)}
                </p>
              </div>
              <div className="rounded-lg border border-line bg-brand-50 px-4 py-3">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-brand-700">
                  Closing balance
                </p>
                <p className="mt-1 font-display text-lg text-brand-800 tabular-nums">
                  {formatMoney(data.closingBalance, currency)}
                </p>
              </div>
            </div>

            <div className="mt-5 overflow-hidden rounded-lg border border-line">
              <Table>
                <THead>
                  <TR>
                    <TH className="pl-4">Date</TH>
                    <TH>Entry</TH>
                    <TH>Description</TH>
                    <TH className="text-right">Debit</TH>
                    <TH className="text-right">Credit</TH>
                    <TH className="pr-4 text-right">Balance</TH>
                  </TR>
                </THead>
                <TBody>
                  <TR className="bg-paper/40">
                    <TD className="pl-4 text-xs text-ink-400" colSpan={5}>
                      Opening balance
                    </TD>
                    <TD className="pr-4 text-right font-medium tabular-nums">
                      <Money value={data.openingBalance} currency={currency} />
                    </TD>
                  </TR>
                  {data.lines.length === 0 ? (
                    <TR>
                      <TD colSpan={6} className="py-8 text-center text-sm text-ink-400">
                        No activity in this period.
                      </TD>
                    </TR>
                  ) : (
                    data.lines.map((line) => (
                      <TR key={line.id}>
                        <TD className="pl-4 text-xs text-ink-500">{formatDate(line.date)}</TD>
                        <TD className="text-xs text-ink-400">
                          JE-{String(line.entryNumber).padStart(4, '0')}
                        </TD>
                        <TD className="max-w-[300px]">
                          <p className="truncate text-ink-700">
                            {line.description || line.memo || '—'}
                          </p>
                          {line.reference ? (
                            <p className="text-[11px] text-ink-400">{line.reference}</p>
                          ) : null}
                        </TD>
                        <TD className="text-right tabular-nums">
                          {Number(line.debit) ? (
                            <Money value={line.debit} currency={currency} />
                          ) : (
                            <span className="text-ink-300">—</span>
                          )}
                        </TD>
                        <TD className="text-right tabular-nums">
                          {Number(line.credit) ? (
                            <Money value={line.credit} currency={currency} />
                          ) : (
                            <span className="text-ink-300">—</span>
                          )}
                        </TD>
                        <TD className="pr-4 text-right font-medium tabular-nums">
                          <Money value={line.balance} currency={currency} />
                        </TD>
                      </TR>
                    ))
                  )}
                </TBody>
                <tfoot>
                  <TR className="border-t border-line bg-paper/60">
                    <TD className="pl-4 font-medium text-ink-700" colSpan={5}>
                      Closing balance
                    </TD>
                    <TD className="pr-4 text-right font-medium">
                      <Money value={data.closingBalance} currency={currency} />
                    </TD>
                  </TR>
                </tfoot>
              </Table>
            </div>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
