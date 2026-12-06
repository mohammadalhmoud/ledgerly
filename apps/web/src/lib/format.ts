import { format } from 'date-fns';

export function formatMoney(
  value: string | number | null | undefined,
  currency = 'USD',
  options: { showSymbol?: boolean } = {},
) {
  const amount = Number(value ?? 0);
  return new Intl.NumberFormat('en-US', {
    style: options.showSymbol === false ? 'decimal' : 'currency',
    currency,
    currencyDisplay: 'narrowSymbol',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(amount) ? amount : 0);
}

export function formatCompactMoney(value: string | number, currency = 'USD') {
  const amount = Number(value ?? 0);
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    currencyDisplay: 'narrowSymbol',
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(Number.isFinite(amount) ? amount : 0);
}

export function parseDateOnly(value: string): Date {
  const [year, month, day] = value.slice(0, 10).split('-').map(Number);
  return new Date(year, (month ?? 1) - 1, day ?? 1);
}

export function formatDate(value: string | null | undefined) {
  if (!value) return '—';
  return format(parseDateOnly(value), 'MMM d, yyyy');
}

export function formatShortDate(value: string | null | undefined) {
  if (!value) return '—';
  return format(parseDateOnly(value), 'MMM d');
}

export function toInputDate(value: Date = new Date()) {
  return format(value, 'yyyy-MM-dd');
}

export function formatMonth(key: string) {
  const [year, month] = key.split('-').map(Number);
  return format(new Date(year, month - 1, 1), 'MMM');
}

export function formatDocNumber(prefix: string, value: number, width = 4) {
  return `${prefix}-${String(value).padStart(width, '0')}`;
}

export function initials(name: string) {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
}

export function todayISO() {
  return toInputDate(new Date());
}

export function startOfMonthISO() {
  const now = new Date();
  return toInputDate(new Date(now.getFullYear(), now.getMonth(), 1));
}

export function startOfYearISO() {
  return `${new Date().getFullYear()}-01-01`;
}

export function endOfMonthISO() {
  const now = new Date();
  return toInputDate(new Date(now.getFullYear(), now.getMonth() + 1, 0));
}

export function toNumber(value: string | number | null | undefined) {
  return Number(value ?? 0);
}
