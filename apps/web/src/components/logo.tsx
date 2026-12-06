import { cn } from '../lib/cn';

export function LogoMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 text-paper shadow-sm',
        className,
      )}
    >
      <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" aria-hidden="true">
        <path
          d="M5.5 4.5h8A3.5 3.5 0 0 1 17 8v11.5H9A3.5 3.5 0 0 1 5.5 16V4.5Z"
          stroke="currentColor"
          strokeWidth="1.7"
        />
        <path
          d="M9 9.5h4.5M9 13h4.5"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
}

export function Logo({ className, inverted }: { className?: string; inverted?: boolean }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <LogoMark />
      <span
        className={cn(
          'font-display text-[23px] font-medium tracking-tight',
          inverted ? 'text-paper' : 'text-ink-900',
        )}
      >
        Ledgerly
      </span>
    </span>
  );
}
