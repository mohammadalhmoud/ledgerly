import type { HTMLAttributes } from 'react';
import { cn } from '../../lib/cn';

type Variant = 'neutral' | 'green' | 'amber' | 'red' | 'blue' | 'violet';

const variants: Record<Variant, string> = {
  neutral: 'bg-paper-deep text-ink-500 ring-line',
  green: 'bg-brand-50 text-brand-700 ring-brand-100',
  amber: 'bg-amber-50 text-amber-700 ring-amber-100',
  red: 'bg-red-50 text-red-700 ring-red-100',
  blue: 'bg-sky-50 text-sky-700 ring-sky-100',
  violet: 'bg-violet-50 text-violet-700 ring-violet-100',
};

export function Badge({
  variant = 'neutral',
  className,
  ...props
}: HTMLAttributes<HTMLSpanElement> & { variant?: Variant }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset',
        variants[variant],
        className,
      )}
      {...props}
    />
  );
}

const statusVariants: Record<string, Variant> = {
  DRAFT: 'neutral',
  SENT: 'blue',
  RECEIVED: 'blue',
  PARTIALLY_PAID: 'amber',
  PAID: 'green',
  POSTED: 'green',
  VOID: 'red',
  OVERDUE: 'red',
};

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  const label = status
    .toLowerCase()
    .split('_')
    .map((word) => word[0]?.toUpperCase() + word.slice(1))
    .join(' ');
  return (
    <Badge variant={statusVariants[status] ?? 'neutral'} className={className}>
      {label}
    </Badge>
  );
}
