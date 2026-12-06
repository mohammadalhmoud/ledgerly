import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Landmark, Pencil, Plus, Search, Trash2, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '../lib/api';
import { formatMoney } from '../lib/format';
import { accountTypeLabels, accountTypeSingular } from '../lib/constants';
import type { Account, AccountType } from '../lib/types';
import { useOrg } from '../context/OrgContext';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Badge } from '../components/ui/badge';
import { Dialog } from '../components/ui/dialog';
import { Field, Input, Select, Textarea } from '../components/ui/input';
import { ConfirmDialog, EmptyState, Money, PageHeader, Skeleton } from '../components/ui/misc';
import { Table, TBody, TD, TH, THead, TR } from '../components/ui/table';

const typeOrder: AccountType[] = ['ASSET', 'LIABILITY', 'EQUITY', 'REVENUE', 'EXPENSE'];

function AccountDialog({
  open,
  onOpenChange,
  account,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  account?: Account | null;
}) {
  const { org } = useOrg();
  const queryClient = useQueryClient();
  const [code, setCode] = useState(account?.code ?? '');
  const [name, setName] = useState(account?.name ?? '');
  const [type, setType] = useState<AccountType>(account?.type ?? 'EXPENSE');
  const [description, setDescription] = useState(account?.description ?? '');
  const [isCashAccount, setIsCashAccount] = useState(account?.isCashAccount ?? false);
  const [isActive, setIsActive] = useState(account?.isActive ?? true);

  const mutation = useMutation({
    mutationFn: () =>
      account
        ? api(`/organizations/${org.id}/accounts/${account.id}`, {
            method: 'PATCH',
            body: {
              code,
              name,
              description: description || null,
              isCashAccount,
              isActive,
            },
          })
        : api(`/organizations/${org.id}/accounts`, {
            method: 'POST',
            body: {
              code,
              name,
              type,
              description: description || undefined,
              isCashAccount,
              isActive,
            },
          }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['accounts', org.id] });
      toast.success(account ? 'Account updated' : 'Account created');
      onOpenChange(false);
    },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={account ? 'Edit account' : 'New account'}
      description={
        account
          ? 'Update the account name, code or visibility.'
          : 'Add an account to your chart of accounts.'
      }
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            onClick={() => mutation.mutate()}
            loading={mutation.isPending}
            disabled={!code.trim() || name.trim().length < 2}
          >
            {account ? 'Save changes' : 'Create account'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-[110px_1fr] gap-3">
          <Field label="Code">
            <Input
              value={code}
              onChange={(event) => setCode(event.target.value)}
              placeholder="5150"
              autoFocus
            />
          </Field>
          <Field label="Name">
            <Input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Insurance"
            />
          </Field>
        </div>
        <Field label="Type" hint={account ? 'The account type cannot be changed.' : undefined}>
          <Select
            value={type}
            onChange={(event) => setType(event.target.value as AccountType)}
            disabled={Boolean(account)}
          >
            {typeOrder.map((value) => (
              <option key={value} value={value}>
                {accountTypeLabels[value]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Description" hint="Optional">
          <Textarea
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            className="min-h-16"
            placeholder="What is this account used for?"
          />
        </Field>
        <div className="space-y-2.5 rounded-lg border border-line bg-paper/50 px-3.5 py-3">
          {type === 'ASSET' ? (
            <label className="flex items-center gap-2.5 text-sm text-ink-700">
              <input
                type="checkbox"
                checked={isCashAccount}
                onChange={(event) => setIsCashAccount(event.target.checked)}
                className="h-4 w-4 rounded border-line accent-brand-600"
              />
              Include in the cash balance on the dashboard
            </label>
          ) : null}
          <label className="flex items-center gap-2.5 text-sm text-ink-700">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(event) => setIsActive(event.target.checked)}
              className="h-4 w-4 rounded border-line accent-brand-600"
            />
            Active — available when creating documents
          </label>
        </div>
      </div>
    </Dialog>
  );
}

export function AccountsPage() {
  const { org, canWrite } = useOrg();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [type, setType] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Account | null>(null);
  const [deleting, setDeleting] = useState<Account | null>(null);

  const { data: accounts = [], isLoading } = useQuery({
    queryKey: ['accounts', org.id],
    queryFn: () => api<Account[]>(`/organizations/${org.id}/accounts`),
  });

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return accounts.filter(
      (account) =>
        (!type || account.type === type) &&
        (!term ||
          account.name.toLowerCase().includes(term) ||
          account.code.toLowerCase().includes(term)),
    );
  }, [accounts, search, type]);

  const grouped = useMemo(
    () =>
      typeOrder
        .map((accountType) => ({
          type: accountType,
          accounts: filtered.filter((account) => account.type === accountType),
        }))
        .filter((group) => group.accounts.length > 0),
    [filtered],
  );

  const deleteMutation = useMutation({
    mutationFn: (accountId: string) =>
      api(`/organizations/${org.id}/accounts/${accountId}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['accounts', org.id] });
      toast.success('Account deleted');
      setDeleting(null);
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const openCreate = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  const openEdit = (account: Account) => {
    setEditing(account);
    setDialogOpen(true);
  };

  const cashTotal = accounts
    .filter((account) => account.isCashAccount && account.type === 'ASSET')
    .reduce((sum, account) => sum + Number(account.balance ?? 0), 0);

  return (
    <div>
      <PageHeader
        eyebrow="The books"
        title="Chart of accounts"
        description="The accounts that make up your ledger. Balances come from posted journal entries."
        actions={
          canWrite ? (
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" /> New account
            </Button>
          ) : null
        }
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <Card>
          <CardContent className="pt-5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.09em] text-ink-400">
              Accounts
            </p>
            <p className="mt-1.5 font-display text-2xl text-ink-900">{accounts.length}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.09em] text-ink-400">
              Active
            </p>
            <p className="mt-1.5 font-display text-2xl text-ink-900">
              {accounts.filter((account) => account.isActive).length}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.09em] text-ink-400">
              Cash on hand
            </p>
            <p className="mt-1.5 font-display text-2xl text-brand-700">
              <Money value={cashTotal} currency={org.currency} />
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end">
        <Field label="Search" className="flex-1">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-300" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Code or account name"
              className="pl-9"
            />
          </div>
        </Field>
        <Field label="Type" className="sm:w-52">
          <Select value={type} onChange={(event) => setType(event.target.value)}>
            <option value="">All types</option>
            {typeOrder.map((value) => (
              <option key={value} value={value}>
                {accountTypeLabels[value]}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-40" />
          ))}
        </div>
      ) : grouped.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Landmark className="h-5 w-5" />}
            title="No accounts match"
            description="Try a different search or add a new account."
            action={
              canWrite ? (
                <Button onClick={openCreate}>
                  <Plus className="h-4 w-4" /> New account
                </Button>
              ) : undefined
            }
          />
        </Card>
      ) : (
        <div className="space-y-4">
          {grouped.map((group) => {
            const total = group.accounts.reduce(
              (sum, account) => sum + Number(account.balance ?? 0),
              0,
            );
            return (
              <Card key={group.type}>
                <CardHeader>
                  <div>
                    <CardTitle>{accountTypeLabels[group.type]}</CardTitle>
                    <p className="mt-1 text-xs text-ink-400">
                      {group.accounts.length} {accountTypeSingular[group.type].toLowerCase()}
                      {group.accounts.length === 1 ? '' : 's'}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-400">
                      Balance
                    </p>
                    <p className="mt-0.5 font-display text-lg text-ink-900 tabular-nums">
                      {formatMoney(total, org.currency)}
                    </p>
                  </div>
                </CardHeader>
                <CardContent className="px-0 pb-0">
                  <Table>
                    <THead>
                      <TR>
                        <TH className="pl-5">Code</TH>
                        <TH>Name</TH>
                        <TH>Flags</TH>
                        <TH className="text-right">Balance</TH>
                        <TH className="w-24 pr-5" />
                      </TR>
                    </THead>
                    <TBody>
                      {group.accounts.map((account) => (
                        <TR key={account.id} className={account.isActive ? '' : 'opacity-60'}>
                          <TD className="pl-5 font-medium text-ink-800 tabular-nums">
                            {account.code}
                          </TD>
                          <TD>
                            <p className="text-ink-700">{account.name}</p>
                            {account.description ? (
                              <p className="max-w-md truncate text-[11px] text-ink-400">
                                {account.description}
                              </p>
                            ) : null}
                          </TD>
                          <TD>
                            <div className="flex flex-wrap gap-1">
                              {account.isCashAccount ? (
                                <Badge variant="green">
                                  <Wallet className="h-2.5 w-2.5" /> Cash
                                </Badge>
                              ) : null}
                              {!account.isActive ? <Badge variant="neutral">Inactive</Badge> : null}
                              {!account.isCashAccount && account.isActive ? (
                                <span className="text-[11px] text-ink-300">—</span>
                              ) : null}
                            </div>
                          </TD>
                          <TD className="text-right tabular-nums">
                            <Money value={account.balance ?? 0} currency={org.currency} />
                          </TD>
                          <TD className="pr-5 text-right">
                            {canWrite ? (
                              <div className="flex justify-end gap-1">
                                <button
                                  type="button"
                                  onClick={() => openEdit(account)}
                                  className="rounded p-1.5 text-ink-300 transition hover:bg-paper-deep hover:text-ink-700"
                                  aria-label="Edit account"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleting(account)}
                                  className="rounded p-1.5 text-ink-300 transition hover:bg-red-50 hover:text-red-600"
                                  aria-label="Delete account"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            ) : null}
                          </TD>
                        </TR>
                      ))}
                    </TBody>
                  </Table>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {dialogOpen ? (
        <AccountDialog
          key={editing?.id ?? 'new'}
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          account={editing}
        />
      ) : null}

      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => (open ? null : setDeleting(null))}
        title={`Delete ${deleting?.name ?? 'account'}?`}
        description="Accounts with transactions cannot be deleted. Deactivate them instead."
        confirmLabel="Delete account"
        destructive
        loading={deleteMutation.isPending}
        onConfirm={() => deleting && deleteMutation.mutate(deleting.id)}
      />
    </div>
  );
}
