import { Link } from 'react-router-dom';
import { Check } from 'lucide-react';
import { Logo } from './logo';

export function AuthShell({
  children,
  heading,
  subheading,
  footer,
}: {
  children: React.ReactNode;
  heading: string;
  subheading: string;
  footer: React.ReactNode;
}) {
  return (
    <div className="grid min-h-screen bg-paper lg:grid-cols-[0.95fr_1.05fr]">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-ink-950 p-10 lg:flex">
        <div className="ledger-grid pointer-events-none absolute inset-0 opacity-[0.07]" />
        <div className="relative">
          <Link to="/">
            <Logo inverted />
          </Link>
        </div>

        <div className="relative max-w-sm">
          <p className="font-display text-[38px] leading-[1.08] tracking-tight text-paper">
            “The first accounting tool our whole team actually enjoys opening.”
          </p>
          <p className="mt-5 text-sm text-paper/45">
            One reliable ledger, clear reports, and no spreadsheet archaeology.
          </p>
          <div className="mt-8 flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-600/20 text-xs font-semibold text-brand-200">
              MA
            </span>
            <div>
              <p className="text-sm font-medium text-paper/90">Maya Anders</p>
              <p className="text-xs text-paper/40">Founder, Northwind Studio</p>
            </div>
          </div>
        </div>

        <div className="relative space-y-2.5">
          {[
            'Double-entry general ledger',
            'Invoices, bills and payments',
            'Reports that reconcile',
          ].map((item) => (
            <div key={item} className="flex items-center gap-2 text-xs text-paper/45">
              <span className="flex h-4 w-4 items-center justify-center rounded-full bg-brand-500/15 text-brand-200">
                <Check className="h-2.5 w-2.5" />
              </span>
              {item}
            </div>
          ))}
        </div>
      </aside>

      <main className="flex flex-col px-6 py-8 sm:px-10">
        <div className="flex items-center justify-between lg:justify-end">
          <Link to="/" className="lg:hidden">
            <Logo />
          </Link>
          <Link to="/" className="text-xs font-medium text-ink-400 transition hover:text-ink-700">
            Back to home
          </Link>
        </div>

        <div className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-[380px]">
            <h1 className="font-display text-[34px] leading-tight tracking-tight text-ink-900">
              {heading}
            </h1>
            <p className="mt-2 text-sm text-ink-400">{subheading}</p>
            <div className="mt-7">{children}</div>
            <div className="mt-6 text-center text-sm text-ink-400">{footer}</div>
          </div>
        </div>

        <p className="text-center text-[11px] text-ink-300">
          Ledgerly is open source under the MIT license.
        </p>
      </main>
    </div>
  );
}
