import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  BookOpen,
  Building2,
  Inbox,
  Mail,
  Pencil,
  Printer,
  Trash2,
  Undo2,
  Wallet,
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '../lib/api';
import { formatDate, formatDocNumber } from '../lib/format';
import type { Bill } from '../lib/types';
import { useOrg } from '../context/OrgContext';
import { PaymentDialog } from '../components/PaymentDialog';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { StatusBadge } from '../components/ui/badge';
import { ConfirmDialog, FullPageLoader, Money } from '../components/ui/misc';
import { Table, TBody, TD, TH, THead, TR } from '../components/ui/table';

export function BillDetailPage() {
  const { org, canWrite } = useOrg();
  const { billId } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [confirm, setConfirm] = useState<'void' | 'delete' | null>(null);

  const { data: bill, isLoading } = useQuery({
    queryKey: ['bill', org.id, billId],
    queryFn: () => api<Bill>(`/organizations/${org.id}/bills/${billId}`),
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['bill', org.id, billId] });
    queryClient.invalidateQueries({ queryKey: ['bills', org.id] });
    queryClient.invalidateQueries({ queryKey: ['dashboard', org.id] });
    queryClient.invalidateQueries({ queryKey: ['journal', org.id] });
    queryClient.invalidateQueries({ queryKey: ['accounts', org.id] });
  };

  const action = useMutation({
    mutationFn: async (kind: 'receive' | 'void' | 'delete') => {
      if (kind === 'delete') {
        return api(`/organizations/${org.id}/bills/${billId}`, { method: 'DELETE' });
      }
      return api(`/organizations/${org.id}/bills/${billId}/${kind}`, { method: 'POST' });
    },
    onSuccess: (_, kind) => {
      invalidate();
      setConfirm(null);
      if (kind === 'delete') {
        toast.success('Draft bill deleted');
        navigate(`/app/${org.id}/bills`);
        return;
      }
      toast.success(kind === 'receive' ? 'Bill received and posted to the ledger' : 'Bill voided');
    },
    onError: (error: Error) => toast.error(error.message),
  });

  if (isLoading) return <FullPageLoader label="Loading bill" />;

  if (!bill) {
    return (
      <Card>
        <div className="px-6 py-16 text-center">
          <p className="font-display text-xl text-ink-900">Bill not found</p>
          <Link to={`/app/${org.id}/bills`} className="mt-5 inline-block">
            <Button variant="secondary">Back to bills</Button>
          </Link>
        </div>
      </Card>
    );
  }

  const activePayments = bill.payments?.filter((payment) => !payment.voidedAt) ?? [];
  const canRecordPayment =
    canWrite && ['RECEIVED', 'PARTIALLY_PAID'].includes(bill.status) && Number(bill.balance) > 0;

  return (
    <div>
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between print-hidden">
        <Link
          to={`/app/${org.id}/bills`}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-400 transition hover:text-ink-700"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> All bills
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => window.print()}>
            <Printer className="h-3.5 w-3.5" /> Print
          </Button>
          {canWrite && bill.status === 'DRAFT' ? (
            <>
              <Link to={`/app/${org.id}/bills/${bill.id}/edit`}>
                <Button variant="secondary" size="sm">
                  <Pencil className="h-3.5 w-3.5" /> Edit
                </Button>
              </Link>
              <Button variant="secondary" size="sm" onClick={() => setConfirm('delete')}>
                <Trash2 className="h-3.5 w-3.5" /> Delete
              </Button>
              <Button size="sm" loading={action.isPending} onClick={() => action.mutate('receive')}>
                <Inbox className="h-3.5 w-3.5" /> Receive bill
              </Button>
            </>
          ) : null}
          {canRecordPayment ? (
            <Button size="sm" onClick={() => setPaymentOpen(true)}>
              <Wallet className="h-3.5 w-3.5" /> Pay bill
            </Button>
          ) : null}
          {canWrite && bill.status !== 'DRAFT' && bill.status !== 'VOID' ? (
            <Button variant="secondary" size="sm" onClick={() => setConfirm('void')}>
              <Undo2 className="h-3.5 w-3.5" /> Void
            </Button>
          ) : null}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.65fr_0.85fr]">
        <div className="space-y-4">
          <Card className="print-card">
            <CardContent className="pt-6">
              <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-amber-600">
                    Bill
                  </p>
                  <h1 className="mt-1 font-display text-3xl text-ink-900">
                    {formatDocNumber('BILL', bill.number)}
                  </h1>
                  <div className="mt-3">
                    <StatusBadge status={bill.isOverdue ? 'OVERDUE' : bill.status} />
                  </div>
                </div>
                <div className="text-left sm:text-right">
                  <p className="text-xs uppercase tracking-wider text-ink-400">Amount due</p>
                  <p className="mt-1 font-display text-3xl text-ink-900 tabular-nums">
                    <Money value={bill.balance} currency={org.currency} />
                  </p>
                  <p className="mt-1 text-xs text-ink-400">Due {formatDate(bill.dueDate)}</p>
                </div>
              </div>

              <div className="mt-8 grid gap-6 border-t border-line-soft pt-6 sm:grid-cols-2">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-400">
                    From
                  </p>
                  <p className="mt-2 text-sm font-medium text-ink-900">{bill.contact.name}</p>
                  {bill.contact.company && bill.contact.company !== bill.contact.name ? (
                    <p className="text-sm text-ink-500">{bill.contact.company}</p>
                  ) : null}
                  {bill.contact.email ? (
                    <p className="mt-1 text-xs text-ink-400">{bill.contact.email}</p>
                  ) : null}
                </div>
                <div className="sm:text-right">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-400">
                    Details
                  </p>
                  <div className="mt-2 space-y-1 text-xs text-ink-500">
                    <p>
                      <span className="text-ink-400">Bill date:</span> {formatDate(bill.billDate)}
                    </p>
                    <p>
                      <span className="text-ink-400">Due:</span> {formatDate(bill.dueDate)}
                    </p>
                    <p>
                      <span className="text-ink-400">Currency:</span> {org.currency}
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-7 overflow-hidden rounded-lg border border-line">
                <Table>
                  <THead>
                    <TR>
                      <TH className="pl-4">Description</TH>
                      <TH>Account</TH>
                      <TH className="text-right">Qty</TH>
                      <TH className="text-right">Price</TH>
                      <TH className="pr-4 text-right">Amount</TH>
                    </TR>
                  </THead>
                  <TBody>
                    {(bill.lines ?? []).map((line) => (
                      <TR key={line.id}>
                        <TD className="pl-4 text-ink-800">{line.description}</TD>
                        <TD className="text-xs text-ink-400">
                          {line.account.code} · {line.account.name}
                        </TD>
                        <TD className="text-right tabular-nums">{Number(line.quantity)}</TD>
                        <TD className="text-right tabular-nums">
                          <Money value={line.unitPrice} currency={org.currency} />
                        </TD>
                        <TD className="pr-4 text-right font-medium">
                          <Money value={line.amount} currency={org.currency} />
                        </TD>
                      </TR>
                    ))}
                  </TBody>
                </Table>
              </div>

              <div className="mt-4 flex justify-end">
                <div className="w-full max-w-[280px] space-y-2 text-sm">
                  <div className="flex justify-between text-ink-400">
                    <span>Subtotal</span>
                    <Money value={bill.subtotal} currency={org.currency} />
                  </div>
                  <div className="flex justify-between text-ink-400">
                    <span>Paid</span>
                    <Money value={bill.amountPaid} currency={org.currency} />
                  </div>
                  <div className="flex justify-between border-t border-line pt-2 font-medium text-ink-900">
                    <span>Balance due</span>
                    <Money
                      value={bill.balance}
                      currency={org.currency}
                      className="font-display text-lg"
                    />
                  </div>
                </div>
              </div>

              {bill.notes ? (
                <div className="mt-6 rounded-lg bg-paper px-4 py-3">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-400">
                    Notes
                  </p>
                  <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-ink-600">
                    {bill.notes}
                  </p>
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card className="print-hidden">
            <CardHeader>
              <div>
                <CardTitle>Payments</CardTitle>
                <p className="mt-1 text-xs text-ink-400">Disbursements applied to this bill</p>
              </div>
              {canRecordPayment ? (
                <Button size="sm" variant="secondary" onClick={() => setPaymentOpen(true)}>
                  <Wallet className="h-3.5 w-3.5" /> Pay bill
                </Button>
              ) : null}
            </CardHeader>
            <CardContent className="px-0 pb-0">
              {activePayments.length === 0 ? (
                <p className="px-5 pb-5 text-sm text-ink-400">No payments recorded yet.</p>
              ) : (
                <Table>
                  <THead>
                    <TR>
                      <TH className="pl-5">Date</TH>
                      <TH>Reference</TH>
                      <TH>Account</TH>
                      <TH className="pr-5 text-right">Amount</TH>
                    </TR>
                  </THead>
                  <TBody>
                    {activePayments.map((payment) => (
                      <TR key={payment.id}>
                        <TD className="pl-5">{formatDate(payment.date)}</TD>
                        <TD className="text-ink-500">{payment.reference || '—'}</TD>
                        <TD className="text-ink-500">
                          {payment.account
                            ? `${payment.account.code} · ${payment.account.name}`
                            : '—'}
                        </TD>
                        <TD className="pr-5 text-right font-medium">
                          <Money value={payment.amount} currency={org.currency} />
                        </TD>
                      </TR>
                    ))}
                  </TBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4 print-hidden">
          <Card>
            <CardHeader>
              <CardTitle>Ledger</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {bill.journalEntry ? (
                <Link
                  to={`/app/${org.id}/journal/${bill.journalEntry.id}`}
                  className="flex items-center gap-3 rounded-lg border border-line bg-paper/60 px-3 py-3 transition hover:border-ink-300"
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
                    <BookOpen className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-medium text-ink-800">
                      JE-{String(bill.journalEntry.number).padStart(4, '0')}
                    </span>
                    <span className="block text-[11px] text-ink-400">
                      {formatDate(bill.journalEntry.date)}
                    </span>
                  </span>
                  <StatusBadge status={bill.journalEntry.status} />
                </Link>
              ) : (
                <div className="rounded-lg border border-dashed border-line px-3 py-4 text-center">
                  <p className="text-xs text-ink-400">
                    No journal entry yet. Receiving the bill posts it automatically.
                  </p>
                </div>
              )}
              <p className="text-[11px] leading-relaxed text-ink-400">
                Debits each expense line and credits accounts payable when received. Payments debit
                the payable and credit cash.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Vendor</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5 text-sm">
              <p className="font-medium text-ink-900">{bill.contact.name}</p>
              {bill.contact.email ? (
                <p className="flex items-center gap-2 text-xs text-ink-500">
                  <Mail className="h-3.5 w-3.5 text-ink-300" /> {bill.contact.email}
                </p>
              ) : null}
              {bill.contact.company ? (
                <p className="flex items-center gap-2 text-xs text-ink-500">
                  <Building2 className="h-3.5 w-3.5 text-ink-300" /> {bill.contact.company}
                </p>
              ) : null}
              <Link
                to={`/app/${org.id}/contacts?type=VENDOR`}
                className="inline-block pt-1 text-xs font-medium text-brand-700 hover:underline"
              >
                View vendor
              </Link>
            </CardContent>
          </Card>
        </div>
      </div>

      <PaymentDialog
        open={paymentOpen}
        onOpenChange={setPaymentOpen}
        orgId={org.id}
        documentId={bill.id}
        kind="bill"
        documentLabel={`${formatDocNumber('BILL', bill.number)} · ${bill.contact.name}`}
        balance={bill.balance}
        currency={org.currency}
        onSuccess={invalidate}
      />

      <ConfirmDialog
        open={confirm === 'void'}
        onOpenChange={(open) => setConfirm(open ? 'void' : null)}
        title="Void this bill?"
        description="The bill and its journal entry will be marked void. Payments must be voided first."
        confirmLabel="Void bill"
        destructive
        loading={action.isPending}
        onConfirm={() => action.mutate('void')}
      />

      <ConfirmDialog
        open={confirm === 'delete'}
        onOpenChange={(open) => setConfirm(open ? 'delete' : null)}
        title="Delete this draft?"
        description="Draft bills can be deleted permanently. This cannot be undone."
        confirmLabel="Delete draft"
        destructive
        loading={action.isPending}
        onConfirm={() => action.mutate('delete')}
      />
    </div>
  );
}
