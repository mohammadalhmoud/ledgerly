import { useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Building2,
  Check,
  ChevronDown,
  FileText,
  Landmark,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Receipt,
  Settings,
  Truck,
  Users,
  X,
} from 'lucide-react';
import { Link, NavLink, Outlet, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '../lib/api';
import { cn } from '../lib/cn';
import type { OrganizationDetail, Role } from '../lib/types';
import { useAuth } from '../context/AuthContext';
import { OrgContext } from '../context/OrgContext';
import { Logo } from './logo';
import { Avatar, FullPageLoader } from './ui/misc';
import { Button } from './ui/button';
import { Dialog } from './ui/dialog';
import { Field, Input, Select } from './ui/input';

const roleLabels: Record<Role, string> = {
  OWNER: 'Owner',
  ADMIN: 'Admin',
  ACCOUNTANT: 'Accountant',
  VIEWER: 'Viewer',
};

const roleRank: Record<Role, number> = { OWNER: 0, ADMIN: 1, ACCOUNTANT: 2, VIEWER: 3 };

function NavItem({
  to,
  icon,
  label,
  active,
  onClick,
}: {
  to: string;
  icon: React.ReactNode;
  label: string;
  active: boolean;
  onClick?: () => void;
}) {
  return (
    <Link
      to={to}
      onClick={onClick}
      className={cn(
        'group flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium transition-colors',
        active
          ? 'bg-white/[0.09] text-white'
          : 'text-paper/55 hover:bg-white/[0.05] hover:text-paper/90',
      )}
    >
      <span
        className={cn(
          'transition-colors',
          active ? 'text-brand-200' : 'text-paper/40 group-hover:text-paper/70',
        )}
      >
        {icon}
      </span>
      {label}
      {active ? <span className="ml-auto h-1.5 w-1.5 rounded-full bg-brand-500" /> : null}
    </Link>
  );
}

function NavGroup({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="mt-5">
      <p className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-paper/30">
        {label}
      </p>
      <div className="space-y-0.5">{children}</div>
    </div>
  );
}

function SidebarContent({
  org,
  role,
  user,
  onNavigate,
  onCreateOrg,
}: {
  org: OrganizationDetail;
  role: Role;
  user: { name: string; email: string };
  onNavigate?: () => void;
  onCreateOrg: () => void;
}) {
  const { user: authUser, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [orgMenuOpen, setOrgMenuOpen] = useState(false);
  const orgMenuRef = useRef<HTMLDivElement>(null);
  const base = `/app/${org.id}`;
  const contactsPath = `${base}/contacts`;
  const searchParams = new URLSearchParams(location.search);
  const contactType = searchParams.get('type');

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (!orgMenuRef.current?.contains(event.target as Node)) setOrgMenuOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  const isActive = (path: string) =>
    location.pathname === path || location.pathname.startsWith(`${path}/`);
  const isContactsActive = (type: string) =>
    location.pathname === contactsPath && contactType === type;

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center px-5">
        <Link to={`${base}/dashboard`} onClick={onNavigate}>
          <Logo inverted />
        </Link>
      </div>

      <div className="px-3" ref={orgMenuRef}>
        <div className="relative">
          <button
            type="button"
            onClick={() => setOrgMenuOpen((open) => !open)}
            className="flex w-full items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.04] p-2.5 text-left transition hover:bg-white/[0.07]"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-600/20 text-brand-200">
              <Building2 className="h-4 w-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-medium text-paper">{org.name}</span>
              <span className="block text-[11px] text-paper/40">{roleLabels[role]}</span>
            </span>
            <ChevronDown className="h-3.5 w-3.5 text-paper/40" />
          </button>

          {orgMenuOpen ? (
            <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-40 animate-pop-in rounded-xl border border-white/10 bg-ink-900 p-1.5 shadow-lift">
              {(authUser?.memberships ?? [])
                .slice()
                .sort((a, b) => roleRank[a.role] - roleRank[b.role])
                .map((membership) => (
                  <button
                    key={membership.id}
                    type="button"
                    onClick={() => {
                      setOrgMenuOpen(false);
                      onNavigate?.();
                      navigate(`/app/${membership.organization.id}/dashboard`);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] text-paper/70 transition hover:bg-white/[0.07] hover:text-paper"
                  >
                    <span className="flex h-6 w-6 items-center justify-center rounded-md bg-white/[0.07] text-[10px] font-semibold uppercase text-paper/70">
                      {membership.organization.name.slice(0, 1)}
                    </span>
                    <span className="min-w-0 flex-1 truncate">{membership.organization.name}</span>
                    {membership.organization.id === org.id ? (
                      <Check className="h-3.5 w-3.5 text-brand-200" />
                    ) : null}
                  </button>
                ))}
              <div className="my-1 h-px bg-white/10" />
              <button
                type="button"
                onClick={() => {
                  setOrgMenuOpen(false);
                  onCreateOrg();
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] text-brand-200 transition hover:bg-white/[0.07]"
              >
                <Plus className="h-3.5 w-3.5" /> New organization
              </button>
            </div>
          ) : null}
        </div>
      </div>

      <nav className="no-scrollbar flex-1 overflow-y-auto px-3 pb-4">
        <NavGroup label="Overview">
          <NavItem
            to={`${base}/dashboard`}
            icon={<LayoutDashboard className="h-4 w-4" />}
            label="Dashboard"
            active={isActive(`${base}/dashboard`)}
            onClick={onNavigate}
          />
        </NavGroup>

        <NavGroup label="Money in">
          <NavItem
            to={`${base}/invoices`}
            icon={<FileText className="h-4 w-4" />}
            label="Invoices"
            active={isActive(`${base}/invoices`)}
            onClick={onNavigate}
          />
          <NavItem
            to={`${contactsPath}?type=CUSTOMER`}
            icon={<Users className="h-4 w-4" />}
            label="Customers"
            active={isContactsActive('CUSTOMER')}
            onClick={onNavigate}
          />
        </NavGroup>

        <NavGroup label="Money out">
          <NavItem
            to={`${base}/bills`}
            icon={<Receipt className="h-4 w-4" />}
            label="Bills"
            active={isActive(`${base}/bills`)}
            onClick={onNavigate}
          />
          <NavItem
            to={`${contactsPath}?type=VENDOR`}
            icon={<Truck className="h-4 w-4" />}
            label="Vendors"
            active={isContactsActive('VENDOR')}
            onClick={onNavigate}
          />
        </NavGroup>

        <NavGroup label="Books">
          <NavItem
            to={`${base}/journal`}
            icon={<BookOpen className="h-4 w-4" />}
            label="Journal"
            active={isActive(`${base}/journal`)}
            onClick={onNavigate}
          />
          <NavItem
            to={`${base}/accounts`}
            icon={<Landmark className="h-4 w-4" />}
            label="Chart of accounts"
            active={isActive(`${base}/accounts`)}
            onClick={onNavigate}
          />
          <NavItem
            to={`${base}/reports`}
            icon={<BarChart3 className="h-4 w-4" />}
            label="Reports"
            active={isActive(`${base}/reports`)}
            onClick={onNavigate}
          />
        </NavGroup>

        <NavGroup label="Workspace">
          <NavItem
            to={`${base}/settings`}
            icon={<Settings className="h-4 w-4" />}
            label="Settings"
            active={isActive(`${base}/settings`)}
            onClick={onNavigate}
          />
        </NavGroup>
      </nav>

      <div className="border-t border-white/10 p-3">
        <div className="flex items-center gap-2.5 rounded-lg px-1 py-1">
          <Avatar name={user.name} className="bg-white/10 text-paper" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-medium text-paper/90">{user.name}</p>
            <p className="truncate text-[11px] text-paper/40">{user.email}</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="rounded-lg p-1.5 text-paper/40 transition hover:bg-white/10 hover:text-paper"
            aria-label="Sign out"
            title="Sign out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
        <p className="mt-2 px-1 text-[10px] text-paper/25">Open source · MIT licensed</p>
      </div>
    </div>
  );
}

function CreateOrganizationDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [name, setName] = useState('');
  const [currency, setCurrency] = useState('USD');
  const { refresh } = useAuth();
  const navigate = useNavigate();

  const mutation = useMutation({
    mutationFn: () =>
      api<OrganizationDetail>('/organizations', {
        method: 'POST',
        body: { name, currency },
      }),
    onSuccess: async (organization) => {
      await refresh();
      toast.success('Organization created');
      onOpenChange(false);
      setName('');
      navigate(`/app/${organization.id}/dashboard`);
    },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="New organization"
      description="Start a separate set of books with its own chart of accounts."
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            onClick={() => mutation.mutate()}
            loading={mutation.isPending}
            disabled={name.trim().length < 2}
          >
            Create organization
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Organization name">
          <Input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="e.g. Northwind Studio"
            autoFocus
          />
        </Field>
        <Field label="Currency" hint="You can change this later in settings.">
          <Select value={currency} onChange={(event) => setCurrency(event.target.value)}>
            {['USD', 'EUR', 'GBP', 'AED', 'JOD', 'SAR', 'CAD', 'AUD', 'INR', 'JPY'].map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </Select>
        </Field>
      </div>
    </Dialog>
  );
}

export function AppLayout() {
  const { orgId } = useParams();
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);

  const membership = user?.memberships.find((item) => item.organization.id === orgId);

  const { data: org, isLoading } = useQuery({
    queryKey: ['organization', orgId],
    queryFn: () => api<OrganizationDetail>(`/organizations/${orgId}`),
    enabled: Boolean(membership),
  });

  useEffect(() => {
    if (!user || membership) return;
    const fallback = user.memberships[0]?.organization.id;
    if (fallback) navigate(`/app/${fallback}/dashboard`, { replace: true });
  }, [user, membership, navigate]);

  if (loading || isLoading) return <FullPageLoader label="Opening your books" />;
  if (!membership || !org || !user) return <FullPageLoader label="Loading workspace" />;

  const canWrite = ['OWNER', 'ADMIN', 'ACCOUNTANT'].includes(membership.role);
  const isAdmin = ['OWNER', 'ADMIN'].includes(membership.role);

  return (
    <OrgContext.Provider value={{ org, membership, role: membership.role, canWrite, isAdmin }}>
      <div className="min-h-screen bg-paper">
        <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 bg-ink-950 lg:block">
          <SidebarContent
            org={org}
            role={membership.role}
            user={user}
            onCreateOrg={() => setCreateOpen(true)}
          />
        </aside>

        {mobileOpen ? (
          <div className="fixed inset-0 z-50 lg:hidden">
            <div
              className="absolute inset-0 animate-fade-in bg-ink-950/50 backdrop-blur-sm"
              onClick={() => setMobileOpen(false)}
            />
            <aside className="relative h-full w-72 max-w-[85vw] animate-pop-in bg-ink-950 shadow-lift">
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="absolute right-3 top-4 rounded-lg p-1.5 text-paper/50 hover:bg-white/10 hover:text-paper"
                aria-label="Close navigation"
              >
                <X className="h-4 w-4" />
              </button>
              <SidebarContent
                org={org}
                role={membership.role}
                user={user}
                onNavigate={() => setMobileOpen(false)}
                onCreateOrg={() => {
                  setMobileOpen(false);
                  setCreateOpen(true);
                }}
              />
            </aside>
          </div>
        ) : null}

        <div className="lg:pl-64">
          <header className="print-hidden sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-paper/85 px-4 backdrop-blur-md sm:px-6 lg:px-8">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="rounded-lg p-1.5 text-ink-500 hover:bg-paper-deep lg:hidden"
                aria-label="Open navigation"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="flex items-center gap-2 text-xs text-ink-400">
                <span className="hidden font-medium text-ink-600 sm:inline">{org.name}</span>
                <span className="hidden text-ink-300 sm:inline">/</span>
                <span className="capitalize">{org.currency}</span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {canWrite ? (
                <Link to={`/app/${org.id}/invoices/new`} className="hidden sm:block">
                  <Button size="sm" variant="secondary">
                    <Plus className="h-3.5 w-3.5" /> New invoice
                  </Button>
                </Link>
              ) : null}
              <div className="flex items-center gap-2 rounded-full border border-line bg-white py-1 pl-1 pr-2.5 shadow-sm">
                <Avatar name={user.name} className="h-6 w-6 text-[10px]" />
                <span className="hidden text-xs font-medium text-ink-700 sm:inline">
                  {user.name.split(' ')[0]}
                </span>
              </div>
            </div>
          </header>

          <main className="print-full mx-auto w-full max-w-[1280px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
            <Outlet />
          </main>
        </div>

        <CreateOrganizationDialog open={createOpen} onOpenChange={setCreateOpen} />
      </div>
    </OrgContext.Provider>
  );
}
