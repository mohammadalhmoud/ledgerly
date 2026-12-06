import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '../lib/api';
import { cn } from '../lib/cn';
import { formatMoney, todayISO } from '../lib/format';
import type { Account, Bill, Contact, Invoice } from '../lib/types';
import { useOrg } from '../context/OrgContext';
import { Button } from './ui/button';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Field, Input, Select, Textarea } from './ui/input';
import { Money, PageHeader } from './ui/misc';
import { Table, TBody, TD, TH, THead, TR } from './ui/table';

type Kind = 'invoice' | 'bill';

interface FormLine {
  key: string;
  accountId: string;
  description: string;
  quantity: string;
  unitPrice: string;
}

interface DocumentPayload {
  contactId: string;
  issueDate: string;
  dueDate: string;
  notes?: string;
  lines: { accountId: string; description: string; quantity: number; unitPrice: number }[];
}

function newLine(accountId = ''): FormLine {
  return {
    key: Math.random().toString(36).slice(2),
    accountId,
    description: '',
    quantity: '1',
    unitPrice: '',
  };
}

export function DocumentForm({
  kind,
  mode,
  document,
}: {
  kind: Kind;
  mode: 'create' | 'edit';
  document?: Invoice | Bill;
}) {
  const { org, canWrite } = useOrg();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const isInvoice = kind === 'invoice';
  const noun = isInvoice ? 'invoice' : 'bill';

  const [contactId, setContactId] = useState(document?.contactId ?? '');
  const [issueDate, setIssueDate] = useState(
    document
      ? (isInvoice ? (document as Invoice).issueDate : (document as Bill).billDate).slice(0, 10)
      : todayISO(),
  );
  const [dueDate, setDueDate] = useState(
    document?.dueDate.slice(0, 10) ??
      new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
  );
  const [notes, setNotes] = useState(document?.notes ?? '');
  const [lines, setLines] = useState<FormLine[]>(() =>
    document?.lines?.length
      ? document.lines.map((line) => ({
          key: line.id,
          accountId: line.accountId,
          description: line.description,
          quantity: String(Number(line.quantity)),
          unitPrice: String(Number(line.unitPrice)),
        }))
      : [newLine()],
  );
  const [sendAfterSave, setSendAfterSave] = useState(false);

  const { data: accounts = [] } = useQuery({
    queryKey: ['accounts', org.id],
    queryFn: () => api<Account[]>(`/organizations/${org.id}/accounts`),
  });

  const { data: contacts = [] } = useQuery({
    queryKey: ['contacts', org.id, isInvoice ? 'CUSTOMER' : 'VENDOR'],
    queryFn: () =>
      api<Contact[]>(`/organizations/${org.id}/contacts?type=${isInvoice ? 'CUSTOMER' : 'VENDOR'}`),
  });

  const lineAccounts = useMemo(() => {
    const allowed = isInvoice ? ['REVENUE'] : ['EXPENSE', 'ASSET'];
    return accounts
      .filter((account) => allowed.includes(account.type) && account.isActive)
      .sort((a, b) => a.code.localeCompare(b.code));
  }, [accounts, isInvoice]);

  useEffect(() => {
    if (!lineAccounts.length) return;
    setLines((current) =>
      current.map((line) => (line.accountId ? line : { ...line, accountId: lineAccounts[0].id })),
    );
  }, [lineAccounts]);

  const total = lines.reduce((sum, line) => {
    const amount = Number(line.quantity || 0) * Number(line.unitPrice || 0);
    return sum + (Number.isFinite(amount) ? amount : 0);
  }, 0);

  const updateLine = (key: string, patch: Partial<FormLine>) =>
    setLines((current) => current.map((line) => (line.key === key ? { ...line, ...patch } : line)));

  const mutation = useMutation({
    mutationFn: async () => {
      const payload: DocumentPayload = {
        contactId,
        issueDate,
        dueDate,
        notes: notes.trim() || undefined,
        lines: lines.map((line) => ({
          accountId: line.accountId,
          description: line.description.trim(),
          quantity: Number(line.quantity),
          unitPrice: Number(line.unitPrice),
        })),
      };
      const base = `/organizations/${org.id}/${kind}s`;
      const saved = document
        ? await api<Invoice | Bill>(`${base}/${document.id}`, { method: 'PATCH', body: payload })
        : await api<Invoice | Bill>(base, { method: 'POST', body: payload });

      if (sendAfterSave) {
        await api(`${base}/${saved.id}/${isInvoice ? 'send' : 'receive'}`, { method: 'POST' });
      }
      return saved;
    },
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: [kind === 'invoice' ? 'invoices' : 'bills'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      toast.success(
        sendAfterSave
          ? `${isInvoice ? 'Invoice sent' : 'Bill received'} and posted to the ledger`
          : `${isInvoice ? 'Invoice' : 'Bill'} saved as draft`,
      );
      navigate(`/app/${org.id}/${kind}s/${saved.id}`);
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!contactId) {
      toast.error(`Choose a ${isInvoice ? 'customer' : 'vendor'}`);
      return;
    }
    const invalid = lines.find(
      (line) =>
        !line.accountId ||
        !line.description.trim() ||
        !(Number(line.quantity) > 0) ||
        !(Number(line.unitPrice) >= 0) ||
        Number(line.quantity) * Number(line.unitPrice) <= 0,
    );
    if (invalid) {
      toast.error('Each line needs an account, description, quantity and price');
      return;
    }
    mutation.mutate();
  };

  if (!canWrite) {
    return (
      <Card>
        <div className="px-6 py-16 text-center">
          <p className="font-display text-xl text-ink-900">Read-only access</p>
          <p className="mt-1 text-sm text-ink-400">Your role cannot create {noun}s.</p>
          <Link to={`/app/${org.id}/${kind}s`} className="mt-5 inline-block">
            <Button variant="secondary">Back to {kind}s</Button>
          </Link>
        </div>
      </Card>
    );
  }

  return (
    <form onSubmit={submit}>
      <Link
        to={`/app/${org.id}/${kind}s`}
        className="mb-5 inline-flex items-center gap-1.5 text-xs font-medium text-ink-400 transition hover:text-ink-700"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> All {kind}s
      </Link>

      <PageHeader
        eyebrow={mode === 'create' ? `New ${noun}` : `Edit draft ${noun}`}
        title={mode === 'create' ? `Create ${noun}` : `Edit ${noun}`}
        description={
          isInvoice
            ? 'Add line items, then save a draft or send it to post the receivable.'
            : 'Record what you owe, then save a draft or receive it to post the payable.'
        }
        actions={
          <>
            <Button
              type="button"
              variant="secondary"
              onClick={() => navigate(`/app/${org.id}/${kind}s`)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="secondary"
              loading={mutation.isPending && !sendAfterSave}
              onClick={() => setSendAfterSave(false)}
            >
              Save draft
            </Button>
            <Button
              type="submit"
              loading={mutation.isPending && sendAfterSave}
              onClick={() => setSendAfterSave(true)}
            >
              {isInvoice ? 'Save & send' : 'Save & receive'}
            </Button>
          </>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[1.6fr_0.9fr]">
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Details</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <Field label={isInvoice ? 'Customer' : 'Vendor'} className="sm:col-span-2">
                <Select
                  value={contactId}
                  onChange={(event) => setContactId(event.target.value)}
                  required
                >
                  <option value="">Select a {isInvoice ? 'customer' : 'vendor'}</option>
                  {contacts.map((contact) => (
                    <option key={contact.id} value={contact.id}>
                      {contact.name}
                      {contact.company && contact.company !== contact.name
                        ? ` — ${contact.company}`
                        : ''}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={isInvoice ? 'Issue date' : 'Bill date'}>
                <Input
                  type="date"
                  value={issueDate}
                  onChange={(event) => setIssueDate(event.target.value)}
                  required
                />
              </Field>
              <Field label="Due date">
                <Input
                  type="date"
                  value={dueDate}
                  min={issueDate}
                  onChange={(event) => setDueDate(event.target.value)}
                  required
                />
              </Field>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Line items</CardTitle>
                <p className="mt-1 text-xs text-ink-400">
                  {isInvoice
                    ? 'Each line credits a revenue account.'
                    : 'Each line debits an expense or asset account.'}
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => setLines((current) => [...current, newLine(lineAccounts[0]?.id)])}
              >
                <Plus className="h-3.5 w-3.5" /> Add line
              </Button>
            </CardHeader>
            <CardContent className="px-0 pb-0">
              <Table>
                <THead>
                  <TR>
                    <TH className="pl-5">Account</TH>
                    <TH>Description</TH>
                    <TH className="w-20 text-right">Qty</TH>
                    <TH className="w-28 text-right">Price</TH>
                    <TH className="w-28 text-right">Amount</TH>
                    <TH className="w-10 pr-4" />
                  </TR>
                </THead>
                <TBody>
                  {lines.map((line) => {
                    const amount = Number(line.quantity || 0) * Number(line.unitPrice || 0);
                    return (
                      <TR key={line.key}>
                        <TD className="pl-5">
                          <Select
                            value={line.accountId}
                            onChange={(event) =>
                              updateLine(line.key, { accountId: event.target.value })
                            }
                            className="min-w-[170px]"
                          >
                            {lineAccounts.map((account) => (
                              <option key={account.id} value={account.id}>
                                {account.code} · {account.name}
                              </option>
                            ))}
                          </Select>
                        </TD>
                        <TD>
                          <Input
                            value={line.description}
                            onChange={(event) =>
                              updateLine(line.key, { description: event.target.value })
                            }
                            placeholder="What is this for?"
                            className="min-w-[160px]"
                          />
                        </TD>
                        <TD>
                          <Input
                            type="number"
                            step="0.01"
                            min="0.01"
                            value={line.quantity}
                            onChange={(event) =>
                              updateLine(line.key, { quantity: event.target.value })
                            }
                            className="text-right tabular-nums"
                          />
                        </TD>
                        <TD>
                          <Input
                            type="number"
                            step="0.01"
                            min="0"
                            value={line.unitPrice}
                            onChange={(event) =>
                              updateLine(line.key, { unitPrice: event.target.value })
                            }
                            placeholder="0.00"
                            className="text-right tabular-nums"
                          />
                        </TD>
                        <TD className="text-right">
                          <Money
                            value={Number.isFinite(amount) ? amount : 0}
                            currency={org.currency}
                          />
                        </TD>
                        <TD className="pr-4 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              setLines((current) =>
                                current.length === 1
                                  ? [newLine(lineAccounts[0]?.id)]
                                  : current.filter((item) => item.key !== line.key),
                              )
                            }
                            className="rounded p-1.5 text-ink-300 transition hover:bg-red-50 hover:text-red-600"
                            aria-label="Remove line"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </TD>
                      </TR>
                    );
                  })}
                </TBody>
              </Table>
              <div className="flex justify-end border-t border-line-soft px-5 py-4">
                <div className="w-full max-w-[240px] space-y-2 text-sm">
                  <div className="flex items-center justify-between text-ink-400">
                    <span>Subtotal</span>
                    <Money value={total} currency={org.currency} />
                  </div>
                  <div className="flex items-center justify-between border-t border-line-soft pt-2">
                    <span className="font-medium text-ink-700">Total</span>
                    <Money
                      value={total}
                      currency={org.currency}
                      className={cn('font-display text-xl text-ink-900')}
                    />
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Notes</CardTitle>
            </CardHeader>
            <CardContent>
              <Textarea
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                placeholder={
                  isInvoice
                    ? 'Payment terms, a thank you note, or a PO number…'
                    : 'Reference numbers, approval details…'
                }
              />
              <p className="mt-3 text-[11px] leading-relaxed text-ink-400">
                {isInvoice
                  ? 'Sending the invoice posts a debit to accounts receivable and credits each revenue line.'
                  : 'Receiving the bill posts a debit to each line and credits accounts payable.'}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Summary</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-ink-400">{isInvoice ? 'Customer' : 'Vendor'}</span>
                <span className="max-w-[55%] truncate font-medium text-ink-700">
                  {contacts.find((contact) => contact.id === contactId)?.name ?? 'Not selected'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-ink-400">Due</span>
                <span className="font-medium text-ink-700">{dueDate || '—'}</span>
              </div>
              <div className="flex items-center justify-between border-t border-line-soft pt-3">
                <span className="font-medium text-ink-700">Total</span>
                <Money
                  value={total}
                  currency={org.currency}
                  className="font-display text-lg text-ink-900"
                />
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </form>
  );
}
