import { AccountType, Prisma, Role } from '@prisma/client';

export interface DefaultAccount {
  code: string;
  name: string;
  type: AccountType;
  isCashAccount?: boolean;
}

/** A practical starter chart of accounts for a small business. */
export const DEFAULT_ACCOUNTS: DefaultAccount[] = [
  { code: '1010', name: 'Business Checking', type: 'ASSET', isCashAccount: true },
  { code: '1020', name: 'Savings Account', type: 'ASSET', isCashAccount: true },
  { code: '1100', name: 'Accounts Receivable', type: 'ASSET' },
  { code: '1200', name: 'Inventory', type: 'ASSET' },
  { code: '1500', name: 'Equipment', type: 'ASSET' },
  { code: '1600', name: 'Accumulated Depreciation', type: 'ASSET' },
  { code: '2000', name: 'Accounts Payable', type: 'LIABILITY' },
  { code: '2100', name: 'Sales Tax Payable', type: 'LIABILITY' },
  { code: '2200', name: 'Loans Payable', type: 'LIABILITY' },
  { code: '3000', name: "Owner's Equity", type: 'EQUITY' },
  { code: '3100', name: 'Retained Earnings', type: 'EQUITY' },
  { code: '4000', name: 'Sales Revenue', type: 'REVENUE' },
  { code: '4100', name: 'Service Revenue', type: 'REVENUE' },
  { code: '4200', name: 'Other Income', type: 'REVENUE' },
  { code: '5000', name: 'Cost of Goods Sold', type: 'EXPENSE' },
  { code: '5100', name: 'Advertising & Marketing', type: 'EXPENSE' },
  { code: '5200', name: 'Rent', type: 'EXPENSE' },
  { code: '5300', name: 'Salaries & Wages', type: 'EXPENSE' },
  { code: '5400', name: 'Software & Subscriptions', type: 'EXPENSE' },
  { code: '5500', name: 'Utilities', type: 'EXPENSE' },
  { code: '5600', name: 'Office Supplies', type: 'EXPENSE' },
  { code: '5700', name: 'Professional Fees', type: 'EXPENSE' },
  { code: '5800', name: 'Travel', type: 'EXPENSE' },
  { code: '5900', name: 'Bank Fees', type: 'EXPENSE' },
  { code: '6000', name: 'Other Expenses', type: 'EXPENSE' },
];

export const DEFAULT_AR_CODE = '1100';
export const DEFAULT_AP_CODE = '2000';

interface CreateOrganizationOptions {
  userId: string;
  name: string;
  currency?: string;
  fiscalYearStartMonth?: number;
}

/**
 * Creates an organization, its owner membership, starter chart of accounts and
 * default account mappings inside an existing transaction.
 */
export async function createOrganizationWithDefaults(
  tx: Prisma.TransactionClient,
  options: CreateOrganizationOptions,
) {
  const organization = await tx.organization.create({
    data: {
      name: options.name.trim(),
      currency: (options.currency ?? 'USD').toUpperCase(),
      fiscalYearStartMonth: options.fiscalYearStartMonth ?? 1,
    },
  });

  await tx.membership.create({
    data: { userId: options.userId, organizationId: organization.id, role: Role.OWNER },
  });

  await tx.account.createMany({
    data: DEFAULT_ACCOUNTS.map((account) => ({
      organizationId: organization.id,
      code: account.code,
      name: account.name,
      type: account.type,
      isCashAccount: account.isCashAccount ?? false,
    })),
  });

  const [ar, ap] = await Promise.all([
    tx.account.findUnique({
      where: { organizationId_code: { organizationId: organization.id, code: DEFAULT_AR_CODE } },
    }),
    tx.account.findUnique({
      where: { organizationId_code: { organizationId: organization.id, code: DEFAULT_AP_CODE } },
    }),
  ]);

  await tx.organizationSettings.create({
    data: {
      organizationId: organization.id,
      defaultArAccountId: ar?.id,
      defaultApAccountId: ap?.id,
    },
  });

  return organization;
}
