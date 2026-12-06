import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, KeyRound, Plus, Settings2, Trash2, Users } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '../lib/api';
import { currencyOptions, roleLabels } from '../lib/constants';
import type { Account, OrganizationDetail, OrganizationSettings, Role } from '../lib/types';
import { useAuth } from '../context/AuthContext';
import { useOrg } from '../context/OrgContext';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Badge } from '../components/ui/badge';
import { Dialog } from '../components/ui/dialog';
import { Field, Input, Select } from '../components/ui/input';
import { ConfirmDialog, PageHeader, Tabs } from '../components/ui/misc';
import { Table, TBody, TD, TH, THead, TR } from '../components/ui/table';

type SettingsTab = 'general' | 'accounting' | 'team';

interface Member {
  id: string;
  role: Role;
  user: { id: string; name: string; email: string };
}

const roleDescriptions: Record<Role, string> = {
  OWNER: 'Full access, including billing and organization deletion',
  ADMIN: 'Manage settings, team and all accounting data',
  ACCOUNTANT: 'Create and post documents and journal entries',
  VIEWER: 'Read-only access to all reports and documents',
};

export function SettingsPage() {
  const { org, role, isAdmin } = useOrg();
  const [tab, setTab] = useState<SettingsTab>('general');

  const tabs: { value: SettingsTab; label: string }[] = [
    { value: 'general', label: 'General' },
    { value: 'accounting', label: 'Accounting' },
    { value: 'team', label: 'Team' },
  ];

  return (
    <div>
      <PageHeader
        eyebrow="Workspace"
        title="Settings"
        description={`Manage ${org.name}, your default accounts and who has access.`}
      />

      <div className="mb-5">
        <Tabs tabs={tabs} value={tab} onChange={setTab} />
      </div>

      {tab === 'general' ? <GeneralSettings /> : null}
      {tab === 'accounting' ? <AccountingSettings /> : null}
      {tab === 'team' ? <TeamSettings isAdmin={isAdmin} currentRole={role} /> : null}
    </div>
  );
}

function GeneralSettings() {
  const { org, isAdmin } = useOrg();
  const { refresh } = useAuth();
  const queryClient = useQueryClient();
  const [name, setName] = useState(org.name);
  const [currency, setCurrency] = useState(org.currency);
  const [fiscalYearStartMonth, setFiscalYearStartMonth] = useState(
    String(org.fiscalYearStartMonth),
  );

  useEffect(() => {
    setName(org.name);
    setCurrency(org.currency);
    setFiscalYearStartMonth(String(org.fiscalYearStartMonth));
  }, [org]);

  const mutation = useMutation({
    mutationFn: () =>
      api<OrganizationDetail>(`/organizations/${org.id}`, {
        method: 'PATCH',
        body: { name, currency, fiscalYearStartMonth: Number(fiscalYearStartMonth) },
      }),
    onSuccess: async () => {
      await refresh();
      queryClient.invalidateQueries({ queryKey: ['organization', org.id] });
      toast.success('Organization updated');
    },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <div className="grid gap-4 lg:grid-cols-[1.4fr_0.8fr]">
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Organization profile</CardTitle>
            <p className="mt-1 text-xs text-ink-400">
              Shown across the app and on printed documents.
            </p>
          </div>
          <Building2 className="h-4 w-4 text-ink-300" />
        </CardHeader>
        <CardContent className="space-y-4">
          <Field label="Organization name">
            <Input
              value={name}
              onChange={(event) => setName(event.target.value)}
              disabled={!isAdmin}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Currency" hint="Used for formatting amounts across the app.">
              <Select
                value={currency}
                onChange={(event) => setCurrency(event.target.value)}
                disabled={!isAdmin}
              >
                {currencyOptions.map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Fiscal year starts" hint="Used for reporting periods.">
              <Select
                value={fiscalYearStartMonth}
                onChange={(event) => setFiscalYearStartMonth(event.target.value)}
                disabled={!isAdmin}
              >
                {Array.from({ length: 12 }).map((_, index) => (
                  <option key={index} value={String(index + 1)}>
                    {new Date(2024, index, 1).toLocaleString('en-US', { month: 'long' })}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          {isAdmin ? (
            <div className="flex justify-end border-t border-line-soft pt-4">
              <Button onClick={() => mutation.mutate()} loading={mutation.isPending}>
                Save changes
              </Button>
            </div>
          ) : (
            <p className="rounded-lg bg-paper px-3.5 py-3 text-xs text-ink-400">
              Only owners and admins can change organization settings.
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Workspace</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div className="flex items-center justify-between">
            <span className="text-ink-400">Members</span>
            <span className="font-medium text-ink-800">{org._count?.memberships ?? 1}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-ink-400">Accounts</span>
            <span className="font-medium text-ink-800">{org._count?.accounts ?? 0}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-ink-400">Invoices</span>
            <span className="font-medium text-ink-800">{org._count?.invoices ?? 0}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-ink-400">Bills</span>
            <span className="font-medium text-ink-800">{org._count?.bills ?? 0}</span>
          </div>
          <div className="border-t border-line-soft pt-3 text-xs text-ink-400">
            <p>
              Organization ID
              <span className="mt-1 block break-all font-mono text-[11px] text-ink-500">
                {org.id}
              </span>
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function AccountingSettings() {
  const { org, isAdmin } = useOrg();
  const queryClient = useQueryClient();

  const { data: settings } = useQuery({
    queryKey: ['settings', org.id],
    queryFn: () => api<OrganizationSettings>(`/organizations/${org.id}/settings`),
  });

  const { data: accounts = [] } = useQuery({
    queryKey: ['accounts', org.id],
    queryFn: () => api<Account[]>(`/organizations/${org.id}/accounts`),
  });

  const [arAccountId, setArAccountId] = useState(settings?.defaultArAccountId ?? '');
  const [apAccountId, setApAccountId] = useState(settings?.defaultApAccountId ?? '');

  useEffect(() => {
    if (!settings) return;
    setArAccountId(settings.defaultArAccountId ?? '');
    setApAccountId(settings.defaultApAccountId ?? '');
  }, [settings]);

  const mutation = useMutation({
    mutationFn: () =>
      api(`/organizations/${org.id}/settings`, {
        method: 'PATCH',
        body: {
          defaultArAccountId: arAccountId || null,
          defaultApAccountId: apAccountId || null,
        },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['settings', org.id] });
      queryClient.invalidateQueries({ queryKey: ['organization', org.id] });
      toast.success('Default accounts updated');
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const assetAccounts = accounts
    .filter((account) => account.type === 'ASSET' && account.isActive)
    .sort((a, b) => a.code.localeCompare(b.code));
  const liabilityAccounts = accounts
    .filter((account) => account.type === 'LIABILITY' && account.isActive)
    .sort((a, b) => a.code.localeCompare(b.code));

  return (
    <div className="grid gap-4 lg:grid-cols-[1.4fr_0.8fr]">
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Default accounts</CardTitle>
            <p className="mt-1 text-xs text-ink-400">
              These accounts are used automatically when invoices, bills and payments post.
            </p>
          </div>
          <Settings2 className="h-4 w-4 text-ink-300" />
        </CardHeader>
        <CardContent className="space-y-4">
          <Field
            label="Accounts receivable"
            hint="Debited when an invoice is sent. Must be an active asset account."
          >
            <Select
              value={arAccountId}
              onChange={(event) => setArAccountId(event.target.value)}
              disabled={!isAdmin}
            >
              <option value="">Not set</option>
              {assetAccounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.code} · {account.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            label="Accounts payable"
            hint="Credited when a bill is received. Must be an active liability account."
          >
            <Select
              value={apAccountId}
              onChange={(event) => setApAccountId(event.target.value)}
              disabled={!isAdmin}
            >
              <option value="">Not set</option>
              {liabilityAccounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.code} · {account.name}
                </option>
              ))}
            </Select>
          </Field>
          {isAdmin ? (
            <div className="flex justify-end border-t border-line-soft pt-4">
              <Button onClick={() => mutation.mutate()} loading={mutation.isPending}>
                Save defaults
              </Button>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>How posting works</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-xs leading-relaxed text-ink-400">
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded bg-brand-50 text-[10px] font-semibold text-brand-700">
              1
            </span>
            Sending an invoice debits AR and credits each revenue line.
          </div>
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded bg-brand-50 text-[10px] font-semibold text-brand-700">
              2
            </span>
            Receiving a bill debits each expense line and credits AP.
          </div>
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded bg-brand-50 text-[10px] font-semibold text-brand-700">
              3
            </span>
            Payments debit or credit the chosen cash or bank account.
          </div>
          <p className="border-t border-line-soft pt-3">
            If a default account is missing, sending invoices or receiving bills will fail with a
            clear error.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

function TeamSettings({ isAdmin, currentRole }: { isAdmin: boolean; currentRole: Role }) {
  const { org } = useOrg();
  const queryClient = useQueryClient();
  const [inviteOpen, setInviteOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<Role>('ACCOUNTANT');
  const [removing, setRemoving] = useState<Member | null>(null);

  const { data: members = [], isLoading } = useQuery({
    queryKey: ['members', org.id],
    queryFn: () => api<Member[]>(`/organizations/${org.id}/members`),
  });

  const invite = useMutation({
    mutationFn: () =>
      api(`/organizations/${org.id}/members`, {
        method: 'POST',
        body: { email: email.trim(), role: inviteRole },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['members', org.id] });
      toast.success('Teammate added');
      setInviteOpen(false);
      setEmail('');
      setInviteRole('ACCOUNTANT');
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const updateRole = useMutation({
    mutationFn: ({ memberId, role }: { memberId: string; role: Role }) =>
      api(`/organizations/${org.id}/members/${memberId}`, { method: 'PATCH', body: { role } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['members', org.id] });
      toast.success('Role updated');
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const remove = useMutation({
    mutationFn: (memberId: string) =>
      api(`/organizations/${org.id}/members/${memberId}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['members', org.id] });
      toast.success('Member removed');
      setRemoving(null);
    },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <>
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Team members</CardTitle>
            <p className="mt-1 text-xs text-ink-400">
              {members.length} {members.length === 1 ? 'person has' : 'people have'} access to this
              organization.
            </p>
          </div>
          {isAdmin ? (
            <Button size="sm" onClick={() => setInviteOpen(true)}>
              <Plus className="h-3.5 w-3.5" /> Add member
            </Button>
          ) : null}
        </CardHeader>
        <CardContent className="px-0 pb-0">
          {isLoading ? (
            <p className="px-5 pb-5 text-sm text-ink-400">Loading members…</p>
          ) : (
            <Table>
              <THead>
                <TR>
                  <TH className="pl-5">Member</TH>
                  <TH>Role</TH>
                  <TH className="pr-5 text-right">Actions</TH>
                </TR>
              </THead>
              <TBody>
                {members.map((member) => (
                  <TR key={member.id}>
                    <TD className="pl-5">
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-ink-800 text-[10px] font-semibold uppercase text-paper">
                          {member.user.name
                            .split(' ')
                            .slice(0, 2)
                            .map((part) => part[0])
                            .join('')}
                        </span>
                        <div>
                          <p className="font-medium text-ink-900">{member.user.name}</p>
                          <p className="text-[11px] text-ink-400">{member.user.email}</p>
                        </div>
                      </div>
                    </TD>
                    <TD>
                      {isAdmin ? (
                        <Select
                          value={member.role}
                          onChange={(event) =>
                            updateRole.mutate({
                              memberId: member.id,
                              role: event.target.value as Role,
                            })
                          }
                          className="h-8 w-40 text-xs"
                        >
                          {(Object.keys(roleLabels) as Role[]).map((value) => (
                            <option
                              key={value}
                              value={value}
                              disabled={value === 'OWNER' && currentRole !== 'OWNER'}
                            >
                              {roleLabels[value]}
                            </option>
                          ))}
                        </Select>
                      ) : (
                        <Badge variant={member.role === 'OWNER' ? 'violet' : 'neutral'}>
                          {roleLabels[member.role]}
                        </Badge>
                      )}
                    </TD>
                    <TD className="pr-5 text-right">
                      {isAdmin ? (
                        <button
                          type="button"
                          onClick={() => setRemoving(member)}
                          className="rounded p-1.5 text-ink-300 transition hover:bg-red-50 hover:text-red-600"
                          aria-label={`Remove ${member.user.name}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      ) : (
                        <span className="text-[11px] text-ink-300">—</span>
                      )}
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {(Object.keys(roleLabels) as Role[]).map((value) => (
          <Card key={value}>
            <CardContent className="pt-4">
              <div className="flex items-center gap-2">
                {value === 'OWNER' ? (
                  <KeyRound className="h-3.5 w-3.5 text-violet-500" />
                ) : (
                  <Users className="h-3.5 w-3.5 text-ink-300" />
                )}
                <p className="text-xs font-semibold text-ink-800">{roleLabels[value]}</p>
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-ink-400">
                {roleDescriptions[value]}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Dialog
        open={inviteOpen}
        onOpenChange={setInviteOpen}
        title="Add a team member"
        description="They need an existing Ledgerly account with this email."
        footer={
          <>
            <Button variant="secondary" onClick={() => setInviteOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => invite.mutate()}
              loading={invite.isPending}
              disabled={!email.includes('@')}
            >
              Add member
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Email address">
            <Input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="teammate@company.com"
              autoFocus
            />
          </Field>
          <Field label="Role" hint={roleDescriptions[inviteRole]}>
            <Select
              value={inviteRole}
              onChange={(event) => setInviteRole(event.target.value as Role)}
            >
              {(Object.keys(roleLabels) as Role[]).map((value) => (
                <option
                  key={value}
                  value={value}
                  disabled={value === 'OWNER' && currentRole !== 'OWNER'}
                >
                  {roleLabels[value]}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </Dialog>

      <ConfirmDialog
        open={Boolean(removing)}
        onOpenChange={(open) => (open ? null : setRemoving(null))}
        title={`Remove ${removing?.user.name ?? 'member'}?`}
        description="They will immediately lose access to this organization's books."
        confirmLabel="Remove member"
        destructive
        loading={remove.isPending}
        onConfirm={() => removing && remove.mutate(removing.id)}
      />
    </>
  );
}
