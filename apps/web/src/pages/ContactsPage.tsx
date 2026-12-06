import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Mail, Pencil, Phone, Plus, Search, Trash2, Users } from 'lucide-react';
import { toast } from 'sonner';
import { api, qs } from '../lib/api';
import { contactTypeLabels } from '../lib/constants';
import type { Contact, ContactType } from '../lib/types';
import { useOrg } from '../context/OrgContext';
import { useDebouncedValue } from '../lib/useDebouncedValue';
import { Button } from '../components/ui/button';
import { Card, CardContent } from '../components/ui/card';
import { Badge } from '../components/ui/badge';
import { Dialog } from '../components/ui/dialog';
import { Field, Input, Select, Textarea } from '../components/ui/input';
import { ConfirmDialog, EmptyState, PageHeader, Skeleton } from '../components/ui/misc';
import { Table, TBody, TD, TH, THead, TR } from '../components/ui/table';

const typeTabs = [
  { value: 'CUSTOMER', label: 'Customers' },
  { value: 'VENDOR', label: 'Vendors' },
  { value: '', label: 'All contacts' },
] as const;

function ContactDialog({
  open,
  onOpenChange,
  contact,
  defaultType,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  contact?: Contact | null;
  defaultType: ContactType;
}) {
  const { org } = useOrg();
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    name: contact?.name ?? '',
    type: contact?.type ?? defaultType,
    email: contact?.email ?? '',
    phone: contact?.phone ?? '',
    company: contact?.company ?? '',
    address: contact?.address ?? '',
    notes: contact?.notes ?? '',
    isActive: contact?.isActive ?? true,
  });

  const update =
    (field: keyof typeof form) =>
    (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      setForm((current) => ({ ...current, [field]: event.target.value }));

  const mutation = useMutation({
    mutationFn: () => {
      const body = {
        name: form.name.trim(),
        type: form.type,
        email: form.email.trim() || undefined,
        phone: form.phone.trim() || undefined,
        company: form.company.trim() || undefined,
        address: form.address.trim() || undefined,
        notes: form.notes.trim() || undefined,
        isActive: form.isActive,
      };
      return contact
        ? api(`/organizations/${org.id}/contacts/${contact.id}`, {
            method: 'PATCH',
            body: {
              ...body,
              email: form.email.trim() || null,
              phone: form.phone.trim() || null,
              company: form.company.trim() || null,
              address: form.address.trim() || null,
              notes: form.notes.trim() || null,
            },
          })
        : api(`/organizations/${org.id}/contacts`, { method: 'POST', body });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['contacts', org.id] });
      toast.success(contact ? 'Contact updated' : 'Contact added');
      onOpenChange(false);
    },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={contact ? 'Edit contact' : 'New contact'}
      description={
        contact
          ? 'Keep customer and vendor details current.'
          : 'Add a customer or vendor to your books.'
      }
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            onClick={() => mutation.mutate()}
            loading={mutation.isPending}
            disabled={form.name.trim().length < 2}
          >
            {contact ? 'Save changes' : 'Add contact'}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" className="sm:col-span-2">
          <Input
            value={form.name}
            onChange={update('name')}
            placeholder="Acme Corporation"
            autoFocus
          />
        </Field>
        <Field label="Type">
          <Select value={form.type} onChange={update('type')}>
            <option value="CUSTOMER">Customer</option>
            <option value="VENDOR">Vendor</option>
            <option value="BOTH">Customer & vendor</option>
          </Select>
        </Field>
        <Field label="Company" hint="Optional">
          <Input value={form.company} onChange={update('company')} placeholder="Acme Corporation" />
        </Field>
        <Field label="Email" hint="Optional">
          <Input
            type="email"
            value={form.email}
            onChange={update('email')}
            placeholder="billing@acme.com"
          />
        </Field>
        <Field label="Phone" hint="Optional">
          <Input value={form.phone} onChange={update('phone')} placeholder="+1 555 010 2030" />
        </Field>
        <Field label="Address" className="sm:col-span-2" hint="Optional">
          <Input
            value={form.address}
            onChange={update('address')}
            placeholder="1 Infinite Loop, Cupertino, CA"
          />
        </Field>
        <Field label="Notes" className="sm:col-span-2" hint="Optional">
          <Textarea
            value={form.notes}
            onChange={update('notes')}
            className="min-h-16"
            placeholder="Payment terms, contact preferences…"
          />
        </Field>
      </div>
    </Dialog>
  );
}

export function ContactsPage() {
  const { org, canWrite } = useOrg();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Contact | null>(null);
  const [deleting, setDeleting] = useState<Contact | null>(null);
  const debouncedSearch = useDebouncedValue(search, 250);

  const typeParam = searchParams.get('type') ?? '';
  const defaultType: ContactType = typeParam === 'VENDOR' ? 'VENDOR' : 'CUSTOMER';

  const { data: contacts = [], isLoading } = useQuery({
    queryKey: ['contacts', org.id, typeParam, debouncedSearch],
    queryFn: () =>
      api<Contact[]>(
        `/organizations/${org.id}/contacts${qs({
          type: typeParam || undefined,
          search: debouncedSearch || undefined,
        })}`,
      ),
  });

  const deleteMutation = useMutation({
    mutationFn: (contactId: string) =>
      api(`/organizations/${org.id}/contacts/${contactId}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['contacts', org.id] });
      toast.success('Contact deleted');
      setDeleting(null);
    },
    onError: (error: Error) => toast.error(error.message),
  });

  useEffect(() => {
    setSearch('');
  }, [typeParam]);

  const openCreate = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  const openEdit = (contact: Contact) => {
    setEditing(contact);
    setDialogOpen(true);
  };

  const heading =
    typeParam === 'VENDOR' ? 'Vendors' : typeParam === 'CUSTOMER' ? 'Customers' : 'Contacts';

  return (
    <div>
      <PageHeader
        eyebrow={typeParam === 'VENDOR' ? 'Money out' : 'Money in'}
        title={heading}
        description={
          typeParam === 'VENDOR'
            ? 'Everyone you buy from. Vendors are used on bills.'
            : typeParam === 'CUSTOMER'
              ? 'Everyone who buys from you. Customers are used on invoices.'
              : 'All customers and vendors in this organization.'
        }
        actions={
          canWrite ? (
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" /> New contact
            </Button>
          ) : null
        }
      />

      <Card>
        <div className="flex flex-col gap-3 border-b border-line-soft p-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex gap-1 rounded-lg bg-paper p-1">
            {typeTabs.map((tab) => (
              <button
                key={tab.value || 'all'}
                type="button"
                onClick={() => {
                  const next = new URLSearchParams(searchParams);
                  if (tab.value) next.set('type', tab.value);
                  else next.delete('type');
                  setSearchParams(next, { replace: true });
                }}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
                  typeParam === tab.value
                    ? 'bg-white text-ink-900 shadow-sm'
                    : 'text-ink-400 hover:text-ink-700'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div className="sm:w-72">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-300" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search name, company or email"
                className="pl-9"
              />
            </div>
          </div>
        </div>

        {isLoading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 5 }).map((_, index) => (
              <Skeleton key={index} className="h-12" />
            ))}
          </div>
        ) : contacts.length === 0 ? (
          <EmptyState
            icon={<Users className="h-5 w-5" />}
            title={search ? 'No contacts match' : `No ${heading.toLowerCase()} yet`}
            description={
              search
                ? 'Try a different search.'
                : `Add your first ${defaultType === 'VENDOR' ? 'vendor' : 'customer'} to use on documents.`
            }
            action={
              canWrite && !search ? (
                <Button onClick={openCreate}>
                  <Plus className="h-4 w-4" /> New contact
                </Button>
              ) : undefined
            }
          />
        ) : (
          <Table>
            <THead>
              <TR>
                <TH className="pl-5">Name</TH>
                <TH>Type</TH>
                <TH>Contact</TH>
                <TH>Documents</TH>
                <TH>Status</TH>
                <TH className="w-24 pr-5" />
              </TR>
            </THead>
            <TBody>
              {contacts.map((contact) => (
                <TR key={contact.id} className={contact.isActive ? '' : 'opacity-60'}>
                  <TD className="pl-5">
                    <p className="font-medium text-ink-900">{contact.name}</p>
                    {contact.company && contact.company !== contact.name ? (
                      <p className="text-[11px] text-ink-400">{contact.company}</p>
                    ) : null}
                  </TD>
                  <TD>
                    <Badge variant={contact.type === 'VENDOR' ? 'amber' : 'blue'}>
                      {contactTypeLabels[contact.type]}
                    </Badge>
                  </TD>
                  <TD>
                    <div className="space-y-0.5 text-xs text-ink-500">
                      {contact.email ? (
                        <p className="flex items-center gap-1.5">
                          <Mail className="h-3 w-3 text-ink-300" /> {contact.email}
                        </p>
                      ) : null}
                      {contact.phone ? (
                        <p className="flex items-center gap-1.5">
                          <Phone className="h-3 w-3 text-ink-300" /> {contact.phone}
                        </p>
                      ) : null}
                      {!contact.email && !contact.phone ? (
                        <span className="text-ink-300">—</span>
                      ) : null}
                    </div>
                  </TD>
                  <TD className="text-xs text-ink-500">
                    {contact._count
                      ? `${contact._count.invoices} invoices · ${contact._count.bills} bills`
                      : '—'}
                  </TD>
                  <TD>
                    <Badge variant={contact.isActive ? 'green' : 'neutral'}>
                      {contact.isActive ? 'Active' : 'Inactive'}
                    </Badge>
                  </TD>
                  <TD className="pr-5 text-right">
                    {canWrite ? (
                      <div className="flex justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(contact)}
                          className="rounded p-1.5 text-ink-300 transition hover:bg-paper-deep hover:text-ink-700"
                          aria-label="Edit contact"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleting(contact)}
                          className="rounded p-1.5 text-ink-300 transition hover:bg-red-50 hover:text-red-600"
                          aria-label="Delete contact"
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
        )}
      </Card>

      {dialogOpen ? (
        <ContactDialog
          key={editing?.id ?? 'new'}
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          contact={editing}
          defaultType={defaultType}
        />
      ) : null}

      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => (open ? null : setDeleting(null))}
        title={`Delete ${deleting?.name ?? 'contact'}?`}
        description="Contacts used on invoices or bills cannot be deleted. Mark them inactive instead."
        confirmLabel="Delete contact"
        destructive
        loading={deleteMutation.isPending}
        onConfirm={() => deleting && deleteMutation.mutate(deleting.id)}
      />
    </div>
  );
}
