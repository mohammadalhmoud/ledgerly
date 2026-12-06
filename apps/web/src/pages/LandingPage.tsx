import { Link, useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { toast } from 'sonner';
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  Check,
  CreditCard,
  FileText,
  GitBranch,
  Server,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { Logo } from '../components/logo';
import { Button } from '../components/ui/button';
import { useAuth, defaultOrganizationId } from '../context/AuthContext';
import { formatMoney } from '../lib/format';

const features = [
  {
    icon: BookOpen,
    title: 'True double-entry',
    body: 'Every transaction posts balanced debits and credits to a proper general ledger. No shortcuts, no mystery numbers.',
  },
  {
    icon: FileText,
    title: 'Invoices & bills',
    body: 'Draft, send and track invoices. Receive vendor bills and know exactly what is outstanding at a glance.',
  },
  {
    icon: CreditCard,
    title: 'Payments that post',
    body: 'Record receipts and disbursements against a cash or bank account. The books update automatically.',
  },
  {
    icon: BarChart3,
    title: 'Reports you can trust',
    body: 'Profit & loss, balance sheet, trial balance and general ledger — generated from the same immutable journal.',
  },
  {
    icon: Users,
    title: 'Built for teams',
    body: 'Invite your accountant with granular roles. Owners, admins, accountants and read-only viewers.',
  },
  {
    icon: Server,
    title: 'Own your data',
    body: 'Self-host with Docker and PostgreSQL. MIT licensed, no per-seat pricing and no lock-in.',
  },
];

const bars = [
  { month: 'Jul', revenue: 48, expenses: 27 },
  { month: 'Aug', revenue: 32, expenses: 28 },
  { month: 'Sep', revenue: 65, expenses: 30 },
  { month: 'Oct', revenue: 24, expenses: 27 },
  { month: 'Nov', revenue: 92, expenses: 31 },
  { month: 'Dec', revenue: 29, expenses: 27 },
];

function DashboardMock() {
  return (
    <div className="relative">
      <div className="absolute -inset-6 rounded-[2rem] bg-brand-100/60 blur-2xl" />
      <div className="relative overflow-hidden rounded-2xl border border-line bg-white shadow-lift">
        <div className="flex items-center justify-between border-b border-line-soft px-5 py-3.5">
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-md bg-ink-900 text-[10px] font-semibold text-paper">
              N
            </span>
            <div>
              <p className="text-[11px] font-semibold text-ink-900">Northwind Studio</p>
              <p className="text-[9px] uppercase tracking-wider text-ink-300">Dashboard</p>
            </div>
          </div>
          <div className="flex gap-1">
            <span className="h-1.5 w-1.5 rounded-full bg-line" />
            <span className="h-1.5 w-1.5 rounded-full bg-line" />
            <span className="h-1.5 w-1.5 rounded-full bg-brand-500" />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 p-4">
          {[
            { label: 'Cash', value: 33843, tone: 'text-ink-900' },
            { label: 'Receivable', value: 9750, tone: 'text-ink-900' },
            { label: 'Payable', value: 3349, tone: 'text-ink-900' },
            { label: 'Net income', value: 16294, tone: 'text-brand-700' },
          ].map((stat) => (
            <div key={stat.label} className="rounded-xl border border-line-soft bg-paper/50 p-3">
              <p className="text-[9px] font-semibold uppercase tracking-[0.12em] text-ink-300">
                {stat.label}
              </p>
              <p className={`mt-1 font-display text-lg tabular-nums ${stat.tone}`}>
                {formatMoney(stat.value)}
              </p>
            </div>
          ))}
        </div>

        <div className="px-4 pb-4">
          <div className="rounded-xl border border-line-soft p-3.5">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-[10px] font-semibold text-ink-700">Revenue vs expenses</p>
              <p className="text-[9px] text-ink-300">Last 6 months</p>
            </div>
            <div className="flex h-24 items-end justify-between gap-2">
              {bars.map((bar) => (
                <div key={bar.month} className="flex flex-1 items-end justify-center gap-1">
                  <div
                    className="w-2.5 rounded-t-sm bg-brand-500/80"
                    style={{ height: `${bar.revenue}%` }}
                  />
                  <div
                    className="w-2.5 rounded-t-sm bg-ink-300/50"
                    style={{ height: `${bar.expenses}%` }}
                  />
                </div>
              ))}
            </div>
            <div className="mt-1.5 flex justify-between text-[8px] text-ink-300">
              {bars.map((bar) => (
                <span key={bar.month}>{bar.month}</span>
              ))}
            </div>
          </div>
        </div>

        <div className="border-t border-line-soft bg-paper/40 px-4 py-3">
          <div className="flex items-center justify-between text-[10px]">
            <span className="font-medium text-ink-700">INV-0007 · Globex Design</span>
            <span className="rounded-full bg-sky-50 px-2 py-0.5 font-medium text-sky-700">
              Sent
            </span>
          </div>
          <div className="mt-1.5 flex items-center justify-between text-[10px]">
            <span className="font-medium text-ink-700">INV-0009 · Initech Labs</span>
            <span className="rounded-full bg-paper-deep px-2 py-0.5 font-medium text-ink-400">
              Draft
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function LandingPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [demoLoading, setDemoLoading] = useState(false);

  const openDemo = async () => {
    setDemoLoading(true);
    try {
      const profile = await login('demo@ledgerly.dev', 'demo1234');
      const orgId = defaultOrganizationId(profile);
      navigate(orgId ? `/app/${orgId}/dashboard` : '/login');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not open the demo');
    } finally {
      setDemoLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-paper">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <Logo />
        <nav className="hidden items-center gap-8 text-[13px] font-medium text-ink-500 md:flex">
          <a href="#features" className="transition hover:text-ink-900">
            Features
          </a>
          <a href="#reports" className="transition hover:text-ink-900">
            Reports
          </a>
          <a href="#open-source" className="transition hover:text-ink-900">
            Open source
          </a>
        </nav>
        <div className="flex items-center gap-2">
          {user ? (
            <Link to={`/app/${defaultOrganizationId(user)}/dashboard`}>
              <Button size="sm">
                Open app <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          ) : (
            <>
              <Link to="/login" className="hidden sm:block">
                <Button variant="ghost" size="sm">
                  Sign in
                </Button>
              </Link>
              <Link to="/register">
                <Button size="sm">
                  Get started <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </Link>
            </>
          )}
        </div>
      </header>

      <main>
        <section className="relative overflow-hidden">
          <div className="ledger-grid pointer-events-none absolute inset-0 opacity-70 [mask-image:radial-gradient(ellipse_at_top,black,transparent_72%)]" />
          <div className="relative mx-auto grid max-w-6xl items-center gap-14 px-6 pb-20 pt-14 lg:grid-cols-[1.02fr_0.98fr] lg:pt-20">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-brand-100 bg-brand-50 px-3 py-1 text-[11px] font-semibold text-brand-700">
                <span className="h-1.5 w-1.5 rounded-full bg-brand-500" />
                Open source · MIT licensed
              </div>
              <h1 className="mt-5 font-display text-[52px] leading-[0.98] tracking-[-0.02em] text-ink-950 sm:text-[68px]">
                Books that
                <br />
                finally <em className="text-brand-700">balance.</em>
              </h1>
              <p className="mt-5 max-w-md text-[15px] leading-relaxed text-ink-500">
                A calm, double-entry accounting workspace for small teams. Invoices, bills, payments
                and reports — all tied to one reliable general ledger.
              </p>
              <div className="mt-7 flex flex-col gap-2.5 sm:flex-row">
                <Button size="lg" onClick={openDemo} loading={demoLoading}>
                  Explore the live demo <ArrowRight className="h-4 w-4" />
                </Button>
                <Link to="/register">
                  <Button size="lg" variant="secondary" className="w-full sm:w-auto">
                    Create your account
                  </Button>
                </Link>
              </div>
              <p className="mt-3 text-xs text-ink-400">
                Demo: <span className="font-medium text-ink-600">demo@ledgerly.dev</span> ·{' '}
                <span className="font-medium text-ink-600">demo1234</span>
              </p>

              <div className="mt-9 flex flex-wrap gap-x-5 gap-y-2 text-xs text-ink-500">
                {['Double-entry by default', 'Financial reports included', 'Self-hosted'].map(
                  (item) => (
                    <span key={item} className="inline-flex items-center gap-1.5">
                      <Check className="h-3.5 w-3.5 text-brand-600" /> {item}
                    </span>
                  ),
                )}
              </div>
            </div>
            <DashboardMock />
          </div>
        </section>

        <section id="features" className="border-y border-line bg-white/60">
          <div className="mx-auto max-w-6xl px-6 py-16">
            <div className="max-w-xl">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-600">
                Everything in its place
              </p>
              <h2 className="mt-2 font-display text-4xl tracking-tight text-ink-900">
                Serious accounting, without the enterprise weight.
              </h2>
            </div>
            <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {features.map((feature) => (
                <div
                  key={feature.title}
                  className="rounded-xl border border-line bg-white p-5 shadow-card transition hover:-translate-y-0.5 hover:shadow-lift"
                >
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
                    <feature.icon className="h-4 w-4" />
                  </div>
                  <h3 className="mt-4 text-sm font-semibold text-ink-900">{feature.title}</h3>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-ink-400">{feature.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="reports" className="mx-auto max-w-6xl px-6 py-20">
          <div className="grid items-center gap-12 lg:grid-cols-2">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-600">
                Reports that reconcile
              </p>
              <h2 className="mt-2 font-display text-4xl leading-tight tracking-tight text-ink-900">
                One ledger.
                <br />
                Every report agrees.
              </h2>
              <p className="mt-4 max-w-md text-sm leading-relaxed text-ink-500">
                Because invoices, bills and payments all post real journal entries, your profit &
                loss, balance sheet and trial balance always tell the same story.
              </p>
              <ul className="mt-6 space-y-3">
                {[
                  'Profit & loss with account-level detail',
                  'Balance sheet that proves A = L + E',
                  'Trial balance with debit and credit totals',
                  'General ledger with running balances',
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2.5 text-sm text-ink-600">
                    <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-brand-100 text-brand-700">
                      <Check className="h-2.5 w-2.5" />
                    </span>
                    {item}
                  </li>
                ))}
              </ul>
              <div className="mt-7 flex items-center gap-2 text-xs text-ink-400">
                <ShieldCheck className="h-4 w-4 text-brand-600" />
                Posted entries are immutable. Corrections are made with a clear audit trail.
              </div>
            </div>

            <div className="rounded-2xl bg-ink-950 p-7 shadow-lift">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-paper/40">
                    Profit & loss
                  </p>
                  <p className="mt-1 text-sm font-medium text-paper">Northwind Studio</p>
                </div>
                <span className="rounded-full border border-brand-500/30 bg-brand-500/10 px-2.5 py-1 text-[10px] font-medium text-brand-200">
                  Balanced
                </span>
              </div>
              <div className="mt-7 space-y-3 text-sm">
                {[
                  { label: 'Sales revenue', value: '$29,750' },
                  { label: 'Service revenue', value: '$1,800' },
                  { label: 'Total revenue', value: '$31,550', strong: true },
                ].map((row) => (
                  <div
                    key={row.label}
                    className={`flex items-center justify-between ${
                      row.strong ? 'border-t border-white/10 pt-3 text-paper' : 'text-paper/60'
                    }`}
                  >
                    <span>{row.label}</span>
                    <span className="tabular-nums">{row.value}</span>
                  </div>
                ))}
              </div>
              <div className="mt-5 space-y-3 text-sm">
                {[
                  { label: 'Rent', value: '$12,000' },
                  { label: 'Salaries & wages', value: '$0' },
                  { label: 'Software & subscriptions', value: '$1,396' },
                  { label: 'Other expenses', value: '$1,860' },
                ].map((row) => (
                  <div key={row.label} className="flex items-center justify-between text-paper/60">
                    <span>{row.label}</span>
                    <span className="tabular-nums">{row.value}</span>
                  </div>
                ))}
              </div>
              <div className="mt-6 flex items-center justify-between rounded-xl bg-brand-600 px-4 py-3.5">
                <span className="text-xs font-medium text-brand-100">Net income</span>
                <span className="font-display text-xl text-white tabular-nums">$16,294</span>
              </div>
            </div>
          </div>
        </section>

        <section id="open-source" className="border-t border-line bg-white/60">
          <div className="mx-auto max-w-6xl px-6 py-16">
            <div className="grid items-center gap-10 rounded-2xl border border-line bg-paper p-8 sm:p-10 lg:grid-cols-[1.2fr_0.8fr]">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-600">
                  Open source
                </p>
                <h2 className="mt-2 font-display text-4xl tracking-tight text-ink-900">
                  Run it on your own terms.
                </h2>
                <p className="mt-3 max-w-lg text-sm leading-relaxed text-ink-500">
                  Ledgerly is built with React, NestJS, Prisma and PostgreSQL. Clone it, self-host
                  it, audit every line, or contribute a feature. The MIT license means it is yours.
                </p>
                <div className="mt-6 flex flex-wrap gap-2">
                  {['React', 'NestJS', 'PostgreSQL', 'Prisma', 'TypeScript'].map((tech) => (
                    <span
                      key={tech}
                      className="rounded-full border border-line bg-white px-2.5 py-1 text-[11px] font-medium text-ink-500"
                    >
                      {tech}
                    </span>
                  ))}
                </div>
              </div>
              <div className="flex flex-col gap-2">
                <a
                  href="https://github.com/mohammadalhmoud/ledgerly"
                  target="_blank"
                  rel="noreferrer"
                >
                  <Button variant="outline" size="lg" className="w-full justify-between">
                    <span className="inline-flex items-center gap-2">
                      <GitBranch className="h-4 w-4" /> Star on GitHub
                    </span>
                    <ArrowUpRight className="h-4 w-4" />
                  </Button>
                </a>
                <Button
                  variant="primary"
                  size="lg"
                  className="w-full justify-between"
                  onClick={openDemo}
                  loading={demoLoading}
                >
                  <span className="inline-flex items-center gap-2">
                    <BookOpen className="h-4 w-4" /> Try the demo
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-6 py-8 text-xs text-ink-400 sm:flex-row">
          <Logo className="scale-90 origin-left" />
          <p>© {new Date().getFullYear()} Ledgerly contributors. MIT licensed.</p>
          <div className="flex gap-5">
            <Link to="/login" className="hover:text-ink-700">
              Sign in
            </Link>
            <a
              href="https://github.com/mohammadalhmoud/ledgerly"
              target="_blank"
              rel="noreferrer"
              className="hover:text-ink-700"
            >
              GitHub
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
