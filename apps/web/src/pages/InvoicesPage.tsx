import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FileText, Plus, Search } from 'lucide-react';
import { api, qs } from '../lib/api';
import { formatDate, formatDocNumber } from '../lib/format';
import type { Invoice, Paginated } from '../lib/types';
import { useOrg } from '../context/OrgContext';
import { useDebouncedValue } from '../lib/useDebouncedValue';
import { Button } from '../components/ui/button';
import { Card, CardContent } from '../components/ui/card';
import { StatusBadge } from '../components/ui/badge';
import { Field, Input, Select } from '../components/ui/input';
import { EmptyState, Money, PageHeader, Pagination, Skeleton } from '../components/ui/misc';
import { Table, TBody, TD, TH, THead, TR } from '../components/ui/table';

export function InvoicesPage() {
  const { org, canWrite } = useOrg();
  const navigate = useNavigate();
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebouncedValue(search, 300);

  const { data, isLoading } = useQuery({
    queryKey: ['invoices', org.id, status, debouncedSearch, page],
    queryFn: () =>
      api<Paginated<Invoice>>(
        `/organizations/${org.id}/invoices${qs({
          status: status || undefined,
          search: debouncedSearch || undefined,
          page,
          pageSize: 20,
        })}`,
      ),
  });

  const totals = data?.data.reduce(
    (acc, invoice) => {
      if (invoice.status !== 'VOID') {
        acc.outstanding += Number(invoice.balance);
        acc.billed += Number(invoice.total);
      }
      return acc;
    },
    { outstanding: 0, billed: 0 },
  ) ?? { outstanding: 0, billed: 0 };

  return (
    <div>
      <PageHeader
        eyebrow="Money in"
        title="Invoices"
        description="Draft, send and collect. Sending an invoice posts it to accounts receivable."
        actions={
          canWrite ? (
            <Link to={`/app/${org.id}/invoices/new`}>
              <Button>
                <Plus className="h-4 w-4" /> New invoice
              </Button>
            </Link>
          ) : null
        }
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <Card>
          <CardContent className="pt-5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.09em] text-ink-400">
              Invoices
            </p>
            <p className="mt-1.5 font-display text-2xl text-ink-900">{data?.meta.total ?? 0}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.09em] text-ink-400">
              Billed · this page
            </p>
            <p className="mt-1.5 font-display text-2xl text-ink-900">
              <Money value={totals.billed} currency={org.currency} />
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.09em] text-ink-400">
              Outstanding · this page
            </p>
            <p className="mt-1.5 font-display text-2xl text-brand-700">
              <Money value={totals.outstanding} currency={org.currency} />
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <div className="flex flex-col gap-3 border-b border-line-soft p-4 sm:flex-row sm:items-end">
          <Field label="Search" className="flex-1">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-300" />
              <Input
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
                placeholder="Customer, note or invoice number"
                className="pl-9"
              />
            </div>
          </Field>
          <Field label="Status" className="sm:w-44">
            <Select
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(1);
              }}
            >
              <option value="">All statuses</option>
              <option value="DRAFT">Draft</option>
              <option value="SENT">Sent</option>
              <option value="PARTIALLY_PAID">Partially paid</option>
              <option value="PAID">Paid</option>
              <option value="VOID">Void</option>
            </Select>
          </Field>
        </div>

        {isLoading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 6 }).map((_, index) => (
              <Skeleton key={index} className="h-12" />
            ))}
          </div>
        ) : !data || data.data.length === 0 ? (
          <EmptyState
            icon={<FileText className="h-5 w-5" />}
            title={search || status ? 'No invoices match' : 'No invoices yet'}
            description={
              search || status
                ? 'Try a different search or clear the filters.'
                : 'Send your first invoice to start tracking receivables.'
            }
            action={
              canWrite && !search && !status ? (
                <Button onClick={() => navigate(`/app/${org.id}/invoices/new`)}>
                  <Plus className="h-4 w-4" /> New invoice
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            <Table>
              <THead>
                <TR>
                  <TH className="pl-5">Invoice</TH>
                  <TH>Customer</TH>
                  <TH>Issued</TH>
                  <TH>Due</TH>
                  <TH>Status</TH>
                  <TH className="text-right">Total</TH>
                  <TH className="pr-5 text-right">Balance</TH>
                </TR>
              </THead>
              <TBody>
                {data.data.map((invoice) => (
                  <TR
                    key={invoice.id}
                    className="cursor-pointer hover:bg-paper/60"
                    onClick={() => navigate(`/app/${org.id}/invoices/${invoice.id}`)}
                  >
                    <TD className="pl-5">
                      <Link
                        to={`/app/${org.id}/invoices/${invoice.id}`}
                        className="whitespace-nowrap font-medium text-ink-900 hover:text-brand-700"
                        onClick={(event) => event.stopPropagation()}
                      >
                        {formatDocNumber('INV', invoice.number)}
                      </Link>
                    </TD>
                    <TD>
                      <p className="text-ink-700">{invoice.contact.name}</p>
                      {invoice.contact.company &&
                      invoice.contact.company !== invoice.contact.name ? (
                        <p className="text-[11px] text-ink-400">{invoice.contact.company}</p>
                      ) : null}
                    </TD>
                    <TD className="text-ink-500">{formatDate(invoice.issueDate)}</TD>
                    <TD>
                      <span
                        className={invoice.isOverdue ? 'font-medium text-red-600' : 'text-ink-500'}
                      >
                        {formatDate(invoice.dueDate)}
                      </span>
                    </TD>
                    <TD>
                      <StatusBadge status={invoice.status} />
                    </TD>
                    <TD className="text-right">
                      <Money value={invoice.total} currency={org.currency} />
                    </TD>
                    <TD className="pr-5 text-right font-medium">
                      <Money value={invoice.balance} currency={org.currency} />
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
            <Pagination
              page={data.meta.page}
              totalPages={data.meta.totalPages}
              total={data.meta.total}
              pageSize={data.meta.pageSize}
              onPageChange={setPage}
            />
          </>
        )}
      </Card>
    </div>
  );
}
