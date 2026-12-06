export type Role = 'OWNER' | 'ADMIN' | 'ACCOUNTANT' | 'VIEWER';
export type AccountType = 'ASSET' | 'LIABILITY' | 'EQUITY' | 'REVENUE' | 'EXPENSE';
export type ContactType = 'CUSTOMER' | 'VENDOR' | 'BOTH';
export type EntryStatus = 'DRAFT' | 'POSTED' | 'VOID';
export type JournalSource = 'MANUAL' | 'INVOICE' | 'BILL' | 'PAYMENT';
export type InvoiceStatus = 'DRAFT' | 'SENT' | 'PARTIALLY_PAID' | 'PAID' | 'VOID';
export type BillStatus = 'DRAFT' | 'RECEIVED' | 'PARTIALLY_PAID' | 'PAID' | 'VOID';
export type PaymentMethod = 'CASH' | 'BANK_TRANSFER' | 'CARD' | 'CHECK' | 'OTHER';
export type PaymentDirection = 'RECEIPT' | 'DISBURSEMENT';

export interface Organization {
  id: string;
  name: string;
  currency: string;
  fiscalYearStartMonth: number;
  createdAt: string;
  updatedAt: string;
  memberCount?: number;
}

export interface OrganizationSettings {
  id: string;
  organizationId: string;
  defaultArAccountId: string | null;
  defaultApAccountId: string | null;
  defaultArAccount: Pick<Account, 'id' | 'code' | 'name' | 'type'> | null;
  defaultApAccount: Pick<Account, 'id' | 'code' | 'name' | 'type'> | null;
}

export interface OrganizationDetail extends Organization {
  settings: OrganizationSettings | null;
  _count: {
    memberships: number;
    accounts: number;
    invoices: number;
    bills: number;
  };
}

export interface Membership {
  id: string;
  role: Role;
  organization: Organization;
  user?: { id: string; name: string; email: string };
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  createdAt: string;
  memberships: Membership[];
}

export interface AuthResponse {
  accessToken: string;
  user: UserProfile;
}

export interface Account {
  id: string;
  organizationId: string;
  code: string;
  name: string;
  type: AccountType;
  description: string | null;
  isCashAccount: boolean;
  isActive: boolean;
  balance?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Contact {
  id: string;
  organizationId: string;
  type: ContactType;
  name: string;
  email: string | null;
  phone: string | null;
  company: string | null;
  address: string | null;
  notes: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  _count?: { invoices: number; bills: number };
}

export interface JournalLine {
  id: string;
  accountId: string;
  description: string | null;
  debit: string;
  credit: string;
  account: Pick<Account, 'id' | 'code' | 'name' | 'type'>;
}

export interface JournalEntry {
  id: string;
  organizationId: string;
  number: number;
  date: string;
  memo: string | null;
  reference: string | null;
  status: EntryStatus;
  source: JournalSource;
  postedAt: string | null;
  voidedAt: string | null;
  totalDebit: string;
  lines?: JournalLine[];
  createdBy?: { id: string; name: string } | null;
  invoice?: { id: string; number: number } | null;
  bill?: { id: string; number: number } | null;
  payment?: { id: string; number: number } | null;
}

export interface Payment {
  id: string;
  organizationId: string;
  number: number;
  direction: PaymentDirection;
  method: PaymentMethod;
  date: string;
  amount: string;
  reference: string | null;
  memo: string | null;
  voidedAt: string | null;
  account?: Pick<Account, 'id' | 'code' | 'name'>;
  journalEntry?: { id: string; number: number; status: EntryStatus } | null;
  invoice?: { id: string; number: number; contact: { name: string } } | null;
  bill?: { id: string; number: number; contact: { name: string } } | null;
}

export interface DocumentLine {
  id: string;
  accountId: string;
  description: string;
  quantity: string;
  unitPrice: string;
  amount: string;
  account: Pick<Account, 'id' | 'code' | 'name' | 'type'>;
}

export interface Invoice {
  id: string;
  organizationId: string;
  number: number;
  contactId: string;
  status: InvoiceStatus;
  issueDate: string;
  dueDate: string;
  notes: string | null;
  subtotal: string;
  total: string;
  amountPaid: string;
  balance: string;
  isOverdue: boolean;
  postedAt: string | null;
  voidedAt: string | null;
  createdAt: string;
  updatedAt: string;
  contact: Contact;
  lines?: DocumentLine[];
  payments?: Payment[];
  journalEntry?: { id: string; number: number; status: EntryStatus; date: string } | null;
}

export interface Bill {
  id: string;
  organizationId: string;
  number: number;
  contactId: string;
  status: BillStatus;
  billDate: string;
  dueDate: string;
  notes: string | null;
  subtotal: string;
  total: string;
  amountPaid: string;
  balance: string;
  isOverdue: boolean;
  postedAt: string | null;
  voidedAt: string | null;
  createdAt: string;
  updatedAt: string;
  contact: Contact;
  lines?: DocumentLine[];
  payments?: Payment[];
  journalEntry?: { id: string; number: number; status: EntryStatus; date: string } | null;
}

export interface Paginated<T> {
  data: T[];
  meta: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

export interface DashboardData {
  currency: string;
  asOf: string;
  cashBalance: string;
  accountsReceivable: string;
  accountsPayable: string;
  revenueThisMonth: string;
  expensesThisMonth: string;
  netIncomeThisMonth: string;
  overdueInvoices: { count: number; total: string };
  monthly: { month: string; revenue: string; expenses: string }[];
  recentInvoices: {
    id: string;
    number: number;
    contactName: string;
    issueDate: string;
    dueDate: string;
    total: string;
    balance: string;
    status: InvoiceStatus;
  }[];
  recentEntries: {
    id: string;
    number: number;
    date: string;
    memo: string | null;
    status: EntryStatus;
    totalDebit: string;
  }[];
}

export interface ProfitLossReport {
  from: string;
  to: string;
  revenue: { accountId: string; code: string; name: string; amount: string }[];
  expenses: { accountId: string; code: string; name: string; amount: string }[];
  totalRevenue: string;
  totalExpenses: string;
  netIncome: string;
}

export interface BalanceSheetReport {
  asOf: string;
  assets: { accountId: string; code: string; name: string; balance: string }[];
  liabilities: { accountId: string; code: string; name: string; balance: string }[];
  equity: { accountId: string; code: string; name: string; balance: string }[];
  totalAssets: string;
  totalLiabilities: string;
  totalEquity: string;
  currentEarnings: string;
  totalLiabilitiesAndEquity: string;
  balanced: boolean;
}

export interface TrialBalanceReport {
  from: string;
  to: string;
  rows: {
    accountId: string;
    code: string;
    name: string;
    type: AccountType;
    debit: string;
    credit: string;
    balance: string;
  }[];
  totalDebit: string;
  totalCredit: string;
  balanced: boolean;
}

export interface GeneralLedgerReport {
  account: Pick<Account, 'id' | 'code' | 'name' | 'type'>;
  from: string;
  to: string;
  openingBalance: string;
  closingBalance: string;
  totalDebit: string;
  totalCredit: string;
  lines: {
    id: string;
    entryId: string;
    entryNumber: number;
    date: string;
    memo: string | null;
    reference: string | null;
    description: string | null;
    debit: string;
    credit: string;
    balance: string;
  }[];
}
