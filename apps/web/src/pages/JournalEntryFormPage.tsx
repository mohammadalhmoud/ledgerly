import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Plus, Scale, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '../lib/api';
import { cn } from '../lib/cn';
import { formatMoney, todayISO } from '../lib/format';
import { accountTypeLabels } from '../lib/constants';
import type { Account, AccountType, JournalEntry } from '../lib/types';
import { useOrg } from '../context/OrgContext';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Field, Input, Select, Textarea } from '../components/ui/input';
import { FullPageLoader, PageHeader } from '../components/ui/misc';
import { Table, TBody, TD, TH, THead, TR } from '../components/ui/table';

interface FormLine {
  key: string;
  accountId: string;
  description: string;
  debit: string;
  credit: string;
}

function newLine(accountId = ''): FormLine {
  return {
    key: Math.random().toString(36).slice(2),
    accountId,
    description: '',
    debit: '',
    credit: '',
  };
}

export function JournalEntryFormPage() {
  const { org } = useOrg();
  const { entryId } = useParams();
  const isEdit = Boolean(entryId);

  const { data: existing, isLoading } = useQuery({
    queryKey: ['journal-entry', org.id, entryId],
    queryFn: () => api<JournalEntry>(`/organizations/${org.id}/journal-entries/${entryId}`),
    enabled: isEdit,
  });

  if (isEdit && isLoading) return <FullPageLoader label="Loading entry" />;

  if (isEdit && existing && existing.status !== 'DRAFT') {
    return (
      <Card>
        <div className="px-6 py-16 text-center">
          <p className="font-display text-xl text-ink-900">This entry is not a draft</p>
          <p className="mt-1 text-sm text-ink-400">Only draft entries can be edited.</p>
          <Link to={`/app/${org.id}/journal/${existing.id}`} className="mt-5 inline-block">
            <Button variant="secondary">View entry</Button>
          </Link>
        </div>
      </Card>
    );
  }

  return <JournalEntryForm key={existing?.id ?? 'new'} existing={existing} />;
}

function JournalEntryForm({ existing }: { existing?: JournalEntry }) {
  const { org, canWrite } = useOrg();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const isEdit = Boolean(existing);

  const { data: accounts = [] } = useQuery({
    queryKey: ['accounts', org.id],
    queryFn: () => api<Account[]>(`/organizations/${org.id}/accounts`),
  });

  const grouped = useMemo(() => {
    const groups = new Map<AccountType, Account[]>();
    for (const account of accounts.filter((item) => item.isActive)) {
      const list = groups.get(account.type) ?? [];
      list.push(account);
      groups.set(account.type, list);
    }
    return [...groups.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([type, list]) => ({
        type,
        accounts: list.sort((a, b) => a.code.localeCompare(b.code)),
      }));
  }, [accounts]);

  const [date, setDate] = useState(existing?.date?.slice(0, 10) ?? todayISO());
  const [memo, setMemo] = useState(existing?.memo ?? '');
  const [reference, setReference] = useState(existing?.reference ?? '');
  const [lines, setLines] = useState<FormLine[]>(() => {
    if (existing?.lines?.length) {
      return existing.lines.map((line) => ({
        key: line.id,
        accountId: line.accountId,
        description: line.description ?? '',
        debit: Number(line.debit) ? String(Number(line.debit)) : '',
        credit: Number(line.credit) ? String(Number(line.credit)) : '',
      }));
    }
    return [newLine(), newLine()];
  });
  const [postAfterSave, setPostAfterSave] = useState(false);

  const totalDebit = lines.reduce((sum, line) => sum + (Number(line.debit) || 0), 0);
  const totalCredit = lines.reduce((sum, line) => sum + (Number(line.credit) || 0), 0);
  const difference = Math.round((totalDebit - totalCredit) * 100) / 100;
  const balanced = Math.abs(difference) < 0.005 && totalDebit > 0;

  const updateLine = (key: string, patch: Partial<FormLine>) =>
    setLines((current) => current.map((line) => (line.key === key ? { ...line, ...patch } : line)));

  const mutation = useMutation({
    mutationFn: async () => {
      const payload = {
        date,
        memo: memo.trim() || undefined,
        reference: reference.trim() || undefined,
        lines: lines.map((line) => ({
          accountId: line.accountId,
          description: line.description.trim() || undefined,
          debit: Number(line.debit) || 0,
          credit: Number(line.credit) || 0,
        })),
      };
      const base = `/organizations/${org.id}/journal-entries`;
      const saved = existing
        ? await api<JournalEntry>(`${base}/${existing.id}`, { method: 'PATCH', body: payload })
        : await api<JournalEntry>(base, { method: 'POST', body: payload });
      if (postAfterSave) {
        await api(`${base}/${saved.id}/post`, { method: 'POST' });
      }
      return saved;
    },
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: ['journal', org.id] });
      queryClient.invalidateQueries({ queryKey: ['journal-entry', org.id, saved.id] });
      queryClient.invalidateQueries({ queryKey: ['dashboard', org.id] });
      queryClient.invalidateQueries({ queryKey: ['accounts', org.id] });
      toast.success(postAfterSave ? 'Journal entry posted' : 'Draft entry saved');
      navigate(`/app/${org.id}/journal/${saved.id}`);
    },
    onError: (error: Error) => toast.error(error.message),
  });

  if (!canWrite) {
    return (
      <Card>
        <div className="px-6 py-16 text-center">
          <p className="font-display text-xl text-ink-900">Read-only access</p>
          <p className="mt-1 text-sm text-ink-400">Your role cannot create journal entries.</p>
          <Link to={`/app/${org.id}/journal`} className="mt-5 inline-block">
            <Button variant="secondary">Back to journal</Button>
          </Link>
        </div>
      </Card>
    );
  }

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!balanced) {
      toast.error('Debits and credits must balance before saving');
      return;
    }
    if (lines.some((line) => !line.accountId)) {
      toast.error('Choose an account for every line');
      return;
    }
    mutation.mutate();
  };

  return (
    <form onSubmit={submit}>
      <Link
        to={`/app/${org.id}/journal`}
        className="mb-5 inline-flex items-center gap-1.5 text-xs font-medium text-ink-400 transition hover:text-ink-700"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> All entries
      </Link>

      <PageHeader
        eyebrow={isEdit ? 'Edit draft' : 'Manual entry'}
        title={isEdit ? 'Edit journal entry' : 'New journal entry'}
        description="Post a balanced double-entry. Total debits must equal total credits."
        actions={
          <>
            <Button
              type="button"
              variant="secondary"
              onClick={() => navigate(`/app/${org.id}/journal`)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="secondary"
              loading={mutation.isPending && !postAfterSave}
              onClick={() => setPostAfterSave(false)}
            >
              Save draft
            </Button>
            <Button
              type="submit"
              loading={mutation.isPending && postAfterSave}
              disabled={!balanced}
              onClick={() => setPostAfterSave(true)}
            >
              Save & post
            </Button>
          </>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[1.7fr_0.8fr]">
        <Card>
          <CardHeader>
            <CardTitle>Lines</CardTitle>
            <div
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium',
                balanced ? 'bg-brand-50 text-brand-700' : 'bg-amber-50 text-amber-700',
              )}
            >
              <Scale className="h-3 w-3" />
              {balanced
                ? 'Balanced'
                : difference === 0
                  ? 'Add amounts'
                  : `Off by ${formatMoney(Math.abs(difference), org.currency)}`}
            </div>
          </CardHeader>
          <CardContent className="px-0 pb-0">
            <Table>
              <THead>
                <TR>
                  <TH className="pl-5">Account</TH>
                  <TH>Description</TH>
                  <TH className="w-32 text-right">Debit</TH>
                  <TH className="w-32 text-right">Credit</TH>
                  <TH className="w-10 pr-4" />
                </TR>
              </THead>
              <TBody>
                {lines.map((line) => (
                  <TR key={line.key}>
                    <TD className="pl-5">
                      <Select
                        value={line.accountId}
                        onChange={(event) =>
                          updateLine(line.key, { accountId: event.target.value })
                        }
                        className="min-w-[180px]"
                      >
                        <option value="">Select an account</option>
                        {grouped.map((group) => (
                          <optgroup key={group.type} label={accountTypeLabels[group.type]}>
                            {group.accounts.map((account) => (
                              <option key={account.id} value={account.id}>
                                {account.code} · {account.name}
                              </option>
                            ))}
                          </optgroup>
                        ))}
                      </Select>
                    </TD>
                    <TD>
                      <Input
                        value={line.description}
                        onChange={(event) =>
                          updateLine(line.key, { description: event.target.value })
                        }
                        placeholder="Optional"
                        className="min-w-[140px]"
                      />
                    </TD>
                    <TD>
                      <Input
                        type="number"
                        step="0.01"
                        min="0"
                        value={line.debit}
                        onChange={(event) =>
                          updateLine(line.key, {
                            debit: event.target.value,
                            credit: event.target.value ? '' : line.credit,
                          })
                        }
                        placeholder="0.00"
                        className="text-right tabular-nums"
                      />
                    </TD>
                    <TD>
                      <Input
                        type="number"
                        step="0.01"
                        min="0"
                        value={line.credit}
                        onChange={(event) =>
                          updateLine(line.key, {
                            credit: event.target.value,
                            debit: event.target.value ? '' : line.debit,
                          })
                        }
                        placeholder="0.00"
                        className="text-right tabular-nums"
                      />
                    </TD>
                    <TD className="pr-4 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          setLines((current) =>
                            current.length <= 2
                              ? current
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
                ))}
              </TBody>
            </Table>
            <div className="flex flex-col gap-3 border-t border-line-soft px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => setLines((current) => [...current, newLine()])}
              >
                <Plus className="h-3.5 w-3.5" /> Add line
              </Button>
              <div className="flex gap-8 text-sm">
                <div className="text-right">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-400">
                    Total debit
                  </p>
                  <p className="mt-0.5 font-medium tabular-nums text-ink-900">
                    {formatMoney(totalDebit, org.currency)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-400">
                    Total credit
                  </p>
                  <p className="mt-0.5 font-medium tabular-nums text-ink-900">
                    {formatMoney(totalCredit, org.currency)}
                  </p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Entry details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <Field label="Date">
              <Input
                type="date"
                value={date}
                onChange={(event) => setDate(event.target.value)}
                required
              />
            </Field>
            <Field label="Memo">
              <Textarea
                value={memo}
                onChange={(event) => setMemo(event.target.value)}
                placeholder="What is this entry for?"
                className="min-h-20"
              />
            </Field>
            <Field label="Reference" hint="Optional document or check number">
              <Input
                value={reference}
                onChange={(event) => setReference(event.target.value)}
                placeholder="e.g. DEP-2026-12"
              />
            </Field>
            <div className="rounded-lg bg-paper px-3.5 py-3 text-[11px] leading-relaxed text-ink-400">
              Draft entries can be edited. Once posted, an entry is immutable — correct it with a
              reversing entry or void it.
            </div>
          </CardContent>
        </Card>
      </div>
    </form>
  );
}
