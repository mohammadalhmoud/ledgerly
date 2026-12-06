import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CheckCircle2, FileText, Pencil, Trash2, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '../lib/api';
import { formatDate } from '../lib/format';
import type { JournalEntry } from '../lib/types';
import { useOrg } from '../context/OrgContext';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { StatusBadge } from '../components/ui/badge';
import { ConfirmDialog, FullPageLoader, Money } from '../components/ui/misc';
import { Table, TBody, TD, TH, THead, TR } from '../components/ui/table';

const sourceLabels: Record<string, string> = {
  MANUAL: 'Manual entry',
  INVOICE: 'Invoice',
  BILL: 'Bill',
  PAYMENT: 'Payment',
};

export function JournalEntryDetailPage() {
  const { org, canWrite } = useOrg();
  const { entryId } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [confirm, setConfirm] = useState<'void' | 'delete' | null>(null);

  const { data: entry, isLoading } = useQuery({
    queryKey: ['journal-entry', org.id, entryId],
    queryFn: () => api<JournalEntry>(`/organizations/${org.id}/journal-entries/${entryId}`),
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['journal-entry', org.id, entryId] });
    queryClient.invalidateQueries({ queryKey: ['journal', org.id] });
    queryClient.invalidateQueries({ queryKey: ['dashboard', org.id] });
    queryClient.invalidateQueries({ queryKey: ['accounts', org.id] });
  };

  const action = useMutation({
    mutationFn: async (kind: 'post' | 'void' | 'delete') => {
      if (kind === 'delete') {
        return api(`/organizations/${org.id}/journal-entries/${entryId}`, { method: 'DELETE' });
      }
      return api(`/organizations/${org.id}/journal-entries/${entryId}/${kind}`, { method: 'POST' });
    },
    onSuccess: (_, kind) => {
      invalidate();
      setConfirm(null);
      if (kind === 'delete') {
        toast.success('Draft entry deleted');
        navigate(`/app/${org.id}/journal`);
        return;
      }
      toast.success(kind === 'post' ? 'Entry posted to the ledger' : 'Entry voided');
    },
    onError: (error: Error) => toast.error(error.message),
  });

  if (isLoading) return <FullPageLoader label="Loading entry" />;

  if (!entry) {
    return (
      <Card>
        <div className="px-6 py-16 text-center">
          <p className="font-display text-xl text-ink-900">Journal entry not found</p>
          <Link to={`/app/${org.id}/journal`} className="mt-5 inline-block">
            <Button variant="secondary">Back to journal</Button>
          </Link>
        </div>
      </Card>
    );
  }

  const lines = entry.lines ?? [];
  const totalDebit = lines.reduce((sum, line) => sum + Number(line.debit), 0);
  const totalCredit = lines.reduce((sum, line) => sum + Number(line.credit), 0);
  const balanced = Math.abs(totalDebit - totalCredit) < 0.005;

  return (
    <div>
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between print-hidden">
        <Link
          to={`/app/${org.id}/journal`}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-400 transition hover:text-ink-700"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> All entries
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          {canWrite && entry.status === 'DRAFT' ? (
            <>
              <Link to={`/app/${org.id}/journal/${entry.id}/edit`}>
                <Button variant="secondary" size="sm">
                  <Pencil className="h-3.5 w-3.5" /> Edit
                </Button>
              </Link>
              <Button variant="secondary" size="sm" onClick={() => setConfirm('delete')}>
                <Trash2 className="h-3.5 w-3.5" /> Delete
              </Button>
              <Button size="sm" loading={action.isPending} onClick={() => action.mutate('post')}>
                <CheckCircle2 className="h-3.5 w-3.5" /> Post entry
              </Button>
            </>
          ) : null}
          {canWrite && entry.status === 'POSTED' && entry.source === 'MANUAL' ? (
            <Button variant="secondary" size="sm" onClick={() => setConfirm('void')}>
              <Undo2 className="h-3.5 w-3.5" /> Void entry
            </Button>
          ) : null}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.7fr_0.8fr]">
        <Card>
          <CardContent className="pt-6">
            <div className="flex flex-col gap-4 border-b border-line-soft pb-5 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-600">
                  Journal entry
                </p>
                <h1 className="mt-1 font-display text-3xl text-ink-900">
                  JE-{String(entry.number).padStart(4, '0')}
                </h1>
                <p className="mt-1 text-sm text-ink-400">{formatDate(entry.date)}</p>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge status={entry.status} />
                <span className="rounded-full bg-paper-deep px-2.5 py-0.5 text-[11px] font-medium text-ink-500">
                  {sourceLabels[entry.source] ?? entry.source}
                </span>
              </div>
            </div>

            <div className="mt-5 grid gap-5 sm:grid-cols-2">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-400">
                  Memo
                </p>
                <p className="mt-1.5 text-sm text-ink-700">{entry.memo || 'No memo'}</p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-400">
                  Reference
                </p>
                <p className="mt-1.5 text-sm text-ink-700">{entry.reference || '—'}</p>
              </div>
            </div>

            <div className="mt-6 overflow-hidden rounded-lg border border-line">
              <Table>
                <THead>
                  <TR>
                    <TH className="pl-4">Account</TH>
                    <TH>Description</TH>
                    <TH className="text-right">Debit</TH>
                    <TH className="pr-4 text-right">Credit</TH>
                  </TR>
                </THead>
                <TBody>
                  {lines.map((line) => (
                    <TR key={line.id}>
                      <TD className="pl-4">
                        <span className="font-medium text-ink-800">{line.account.code}</span>
                        <span className="ml-2 text-ink-500">{line.account.name}</span>
                      </TD>
                      <TD className="text-xs text-ink-400">{line.description || '—'}</TD>
                      <TD className="text-right tabular-nums">
                        {Number(line.debit) ? (
                          <Money value={line.debit} currency={org.currency} />
                        ) : (
                          <span className="text-ink-300">—</span>
                        )}
                      </TD>
                      <TD className="pr-4 text-right tabular-nums">
                        {Number(line.credit) ? (
                          <Money value={line.credit} currency={org.currency} />
                        ) : (
                          <span className="text-ink-300">—</span>
                        )}
                      </TD>
                    </TR>
                  ))}
                </TBody>
                <tfoot>
                  <TR className="border-t border-line bg-paper/60">
                    <TD className="pl-4 font-medium text-ink-700" colSpan={2}>
                      Totals
                      {balanced ? (
                        <span className="ml-2 inline-flex items-center gap-1 text-[11px] font-normal text-brand-700">
                          <CheckCircle2 className="h-3 w-3" /> Balanced
                        </span>
                      ) : (
                        <span className="ml-2 text-[11px] font-normal text-red-600">
                          Unbalanced
                        </span>
                      )}
                    </TD>
                    <TD className="text-right font-medium">
                      <Money value={totalDebit} currency={org.currency} />
                    </TD>
                    <TD className="pr-4 text-right font-medium">
                      <Money value={totalCredit} currency={org.currency} />
                    </TD>
                  </TR>
                </tfoot>
              </Table>
            </div>
          </CardContent>
        </Card>

        <div className="space-y-4 print-hidden">
          <Card>
            <CardHeader>
              <CardTitle>Source</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              {entry.invoice ? (
                <Link
                  to={`/app/${org.id}/invoices/${entry.invoice.id}`}
                  className="flex items-center gap-2 text-brand-700 hover:underline"
                >
                  <FileText className="h-4 w-4" /> Invoice #{entry.invoice.number}
                </Link>
              ) : entry.bill ? (
                <Link
                  to={`/app/${org.id}/bills/${entry.bill.id}`}
                  className="flex items-center gap-2 text-brand-700 hover:underline"
                >
                  <FileText className="h-4 w-4" /> Bill #{entry.bill.number}
                </Link>
              ) : entry.payment ? (
                <p className="text-ink-500">Payment #{entry.payment.number}</p>
              ) : (
                <p className="text-ink-500">Manual entry</p>
              )}
              <div className="border-t border-line-soft pt-3 text-xs text-ink-400">
                <p>
                  <span className="text-ink-400">Created:</span>{' '}
                  {formatDate(entry.postedAt ?? entry.date)}
                </p>
                {entry.createdBy ? (
                  <p className="mt-1">
                    <span className="text-ink-400">By:</span> {entry.createdBy.name}
                  </p>
                ) : null}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>What this does</CardTitle>
            </CardHeader>
            <CardContent className="text-[11px] leading-relaxed text-ink-400">
              A journal entry moves money between accounts. Debits increase assets and expenses;
              credits increase liabilities, equity and revenue. Posted entries feed every financial
              report.
            </CardContent>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={confirm === 'void'}
        onOpenChange={(open) => setConfirm(open ? 'void' : null)}
        title="Void this entry?"
        description="Voiding keeps the entry in the audit trail but removes it from reports."
        confirmLabel="Void entry"
        destructive
        loading={action.isPending}
        onConfirm={() => action.mutate('void')}
      />

      <ConfirmDialog
        open={confirm === 'delete'}
        onOpenChange={(open) => setConfirm(open ? 'delete' : null)}
        title="Delete this draft?"
        description="Draft entries can be deleted permanently. This cannot be undone."
        confirmLabel="Delete draft"
        destructive
        loading={action.isPending}
        onConfirm={() => action.mutate('delete')}
      />
    </div>
  );
}
