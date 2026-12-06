import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { BookOpen, Plus, Search } from 'lucide-react';
import { api, qs } from '../lib/api';
import { formatDate } from '../lib/format';
import type { JournalEntry, Paginated } from '../lib/types';
import { useOrg } from '../context/OrgContext';
import { useDebouncedValue } from '../lib/useDebouncedValue';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { StatusBadge } from '../components/ui/badge';
import { Field, Input, Select } from '../components/ui/input';
import { EmptyState, Money, PageHeader, Pagination, Skeleton } from '../components/ui/misc';
import { Table, TBody, TD, TH, THead, TR } from '../components/ui/table';

const sourceLabels: Record<string, string> = {
  MANUAL: 'Manual',
  INVOICE: 'Invoice',
  BILL: 'Bill',
  PAYMENT: 'Payment',
};

export function JournalPage() {
  const { org, canWrite } = useOrg();
  const navigate = useNavigate();
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebouncedValue(search, 300);

  const { data, isLoading } = useQuery({
    queryKey: ['journal', org.id, status, debouncedSearch, page],
    queryFn: () =>
      api<Paginated<JournalEntry>>(
        `/organizations/${org.id}/journal-entries${qs({
          status: status || undefined,
          search: debouncedSearch || undefined,
          page,
          pageSize: 20,
        })}`,
      ),
  });

  return (
    <div>
      <PageHeader
        eyebrow="The books"
        title="General journal"
        description="Every debit and credit, in one immutable record. Documents post here automatically."
        actions={
          canWrite ? (
            <Link to={`/app/${org.id}/journal/new`}>
              <Button>
                <Plus className="h-4 w-4" /> New entry
              </Button>
            </Link>
          ) : null
        }
      />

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
                placeholder="Memo or reference"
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
              <option value="POSTED">Posted</option>
              <option value="VOID">Void</option>
            </Select>
          </Field>
        </div>

        {isLoading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 8 }).map((_, index) => (
              <Skeleton key={index} className="h-11" />
            ))}
          </div>
        ) : !data || data.data.length === 0 ? (
          <EmptyState
            icon={<BookOpen className="h-5 w-5" />}
            title={search || status ? 'No entries match' : 'The journal is empty'}
            description={
              search || status
                ? 'Try a different search or clear the filters.'
                : 'Send an invoice or record a manual entry to get started.'
            }
            action={
              canWrite && !search && !status ? (
                <Button onClick={() => navigate(`/app/${org.id}/journal/new`)}>
                  <Plus className="h-4 w-4" /> New entry
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            <Table>
              <THead>
                <TR>
                  <TH className="pl-5">Entry</TH>
                  <TH>Date</TH>
                  <TH>Memo</TH>
                  <TH>Source</TH>
                  <TH>Status</TH>
                  <TH className="pr-5 text-right">Debit</TH>
                </TR>
              </THead>
              <TBody>
                {data.data.map((entry) => (
                  <TR
                    key={entry.id}
                    className="cursor-pointer hover:bg-paper/60"
                    onClick={() => navigate(`/app/${org.id}/journal/${entry.id}`)}
                  >
                    <TD className="pl-5">
                      <Link
                        to={`/app/${org.id}/journal/${entry.id}`}
                        className="font-medium text-ink-900 hover:text-brand-700"
                        onClick={(event) => event.stopPropagation()}
                      >
                        JE-{String(entry.number).padStart(4, '0')}
                      </Link>
                    </TD>
                    <TD className="text-ink-500">{formatDate(entry.date)}</TD>
                    <TD className="max-w-[260px]">
                      <p className="truncate text-ink-700">{entry.memo || '—'}</p>
                      {entry.reference ? (
                        <p className="text-[11px] text-ink-400">{entry.reference}</p>
                      ) : null}
                    </TD>
                    <TD>
                      <span className="text-xs text-ink-400">
                        {sourceLabels[entry.source] ?? entry.source}
                      </span>
                    </TD>
                    <TD>
                      <StatusBadge status={entry.status} />
                    </TD>
                    <TD className="pr-5 text-right font-medium">
                      <Money value={entry.totalDebit} currency={org.currency} />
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
