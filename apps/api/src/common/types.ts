import { AccountType, Role } from '@prisma/client';

export interface AuthUser {
  userId: string;
  email: string;
  name: string;
}

export interface RequestMembership {
  id: string;
  role: Role;
  userId: string;
  organizationId: string;
  organization: {
    id: string;
    name: string;
    currency: string;
    fiscalYearStartMonth: number;
  };
}

export interface OrganizationRef {
  id: string;
  name: string;
  currency: string;
  fiscalYearStartMonth: number;
}

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  ASSET: 'Asset',
  LIABILITY: 'Liability',
  EQUITY: 'Equity',
  REVENUE: 'Revenue',
  EXPENSE: 'Expense',
};
