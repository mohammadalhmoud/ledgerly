import type { AccountType, ContactType, PaymentMethod, Role } from './types';

export const accountTypeLabels: Record<AccountType, string> = {
  ASSET: 'Assets',
  LIABILITY: 'Liabilities',
  EQUITY: 'Equity',
  REVENUE: 'Revenue',
  EXPENSE: 'Expenses',
};

export const accountTypeSingular: Record<AccountType, string> = {
  ASSET: 'Asset',
  LIABILITY: 'Liability',
  EQUITY: 'Equity',
  REVENUE: 'Revenue',
  EXPENSE: 'Expense',
};

export const contactTypeLabels: Record<ContactType, string> = {
  CUSTOMER: 'Customer',
  VENDOR: 'Vendor',
  BOTH: 'Customer & vendor',
};

export const roleLabels: Record<Role, string> = {
  OWNER: 'Owner',
  ADMIN: 'Admin',
  ACCOUNTANT: 'Accountant',
  VIEWER: 'Viewer',
};

export const paymentMethodLabels: Record<PaymentMethod, string> = {
  CASH: 'Cash',
  BANK_TRANSFER: 'Bank transfer',
  CARD: 'Card',
  CHECK: 'Check',
  OTHER: 'Other',
};

export const currencyOptions = [
  'USD',
  'EUR',
  'GBP',
  'AED',
  'JOD',
  'SAR',
  'CAD',
  'AUD',
  'INR',
  'JPY',
];
