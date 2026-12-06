import {
  BillStatus,
  EntryStatus,
  InvoiceStatus,
  JournalSource,
  PaymentDirection,
  PaymentMethod,
  Prisma,
  PrismaClient,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { createOrganizationWithDefaults } from '../src/organizations/organization-setup';
import { formatDocNumber } from '../src/common/utils';

const prisma = new PrismaClient();

const DEMO_EMAIL = 'demo@ledgerly.dev';
const DEMO_PASSWORD = 'demo1234';

const NOW = new Date();
const YEAR = NOW.getUTCFullYear();
const MONTH = NOW.getUTCMonth();
const DAY = NOW.getUTCDate();

const date = (monthOffset: number, day: number) =>
  new Date(Date.UTC(YEAR, MONTH + monthOffset, day));
const daysAgo = (days: number) => new Date(Date.UTC(YEAR, MONTH, DAY - days));
const daysFromNow = (days: number) => new Date(Date.UTC(YEAR, MONTH, DAY + days));

async function main() {
  const existing = await prisma.user.findUnique({ where: { email: DEMO_EMAIL } });
  if (existing) {
    const organizations = await prisma.organization.findMany({
      where: { memberships: { some: { userId: existing.id } } },
    });
    for (const organization of organizations) {
      await prisma.organization.delete({ where: { id: organization.id } });
    }
    await prisma.user.delete({ where: { id: existing.id } });
  }

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  await prisma.$transaction(
    async (tx) => {
      const user = await tx.user.create({
        data: {
          name: 'Demo Accountant',
          email: DEMO_EMAIL,
          passwordHash,
        },
      });

      const organization = await createOrganizationWithDefaults(tx, {
        userId: user.id,
        name: 'Northwind Studio',
        currency: 'USD',
      });

      const accounts = await tx.account.findMany({ where: { organizationId: organization.id } });
      const accountByCode = new Map(accounts.map((account) => [account.code, account]));
      const accountId = (code: string) => {
        const account = accountByCode.get(code);
        if (!account) throw new Error(`Missing seed account ${code}`);
        return account.id;
      };

      const contactData = [
        {
          key: 'acme',
          name: 'Acme Corporation',
          type: 'CUSTOMER' as const,
          email: 'billing@acme.test',
          company: 'Acme Corporation',
        },
        {
          key: 'globex',
          name: 'Globex Design',
          type: 'CUSTOMER' as const,
          email: 'accounts@globex.test',
          company: 'Globex Design Co.',
        },
        {
          key: 'initech',
          name: 'Initech Labs',
          type: 'CUSTOMER' as const,
          email: 'finance@initech.test',
          company: 'Initech Labs',
        },
        {
          key: 'rent',
          name: 'Harbor Property Group',
          type: 'VENDOR' as const,
          email: 'rent@harbor.test',
          company: 'Harbor Property Group',
        },
        {
          key: 'cloud',
          name: 'CloudHost',
          type: 'VENDOR' as const,
          email: 'billing@cloudhost.test',
          company: 'CloudHost Inc.',
        },
        {
          key: 'staples',
          name: 'Staples',
          type: 'VENDOR' as const,
          email: 'orders@staples.test',
          company: 'Staples',
        },
        {
          key: 'ads',
          name: 'Brightside Media',
          type: 'VENDOR' as const,
          email: 'hello@brightside.test',
          company: 'Brightside Media',
        },
        {
          key: 'utilities',
          name: 'City Utilities',
          type: 'VENDOR' as const,
          email: 'billing@cityutilities.test',
          company: 'City Utilities',
        },
      ];

      const contacts = {} as Record<string, { id: string; name: string }>;
      for (const contact of contactData) {
        const created = await tx.contact.create({
          data: {
            organizationId: organization.id,
            name: contact.name,
            type: contact.type,
            email: contact.email,
            company: contact.company,
          },
        });
        contacts[contact.key] = created;
      }

      let journalNumber = 0;
      let invoiceNumber = 0;
      let billNumber = 0;
      let paymentNumber = 0;

      interface EntryLine {
        account: string;
        description?: string;
        debit?: Prisma.Decimal.Value;
        credit?: Prisma.Decimal.Value;
      }

      interface EntryOptions {
        source?: JournalSource;
        status?: EntryStatus;
        reference?: string;
        invoiceId?: string;
        billId?: string;
        paymentId?: string;
      }

      const createEntry = async (
        entryDate: Date,
        memo: string,
        lines: EntryLine[],
        options: EntryOptions = {},
      ) => {
        const number = (journalNumber += 1);
        const status = options.status ?? EntryStatus.POSTED;
        return tx.journalEntry.create({
          data: {
            organizationId: organization.id,
            number,
            date: entryDate,
            memo,
            reference: options.reference,
            source: options.source ?? JournalSource.MANUAL,
            status,
            postedAt: status === EntryStatus.POSTED ? entryDate : null,
            invoiceId: options.invoiceId,
            billId: options.billId,
            paymentId: options.paymentId,
            lines: {
              create: lines.map((line) => ({
                accountId: accountId(line.account),
                description: line.description,
                debit: new Prisma.Decimal(line.debit ?? 0),
                credit: new Prisma.Decimal(line.credit ?? 0),
              })),
            },
          },
        });
      };

      const createPayment = async (options: {
        direction: PaymentDirection;
        date: Date;
        amount: number;
        invoiceId?: string;
        billId?: string;
        memo?: string;
      }) => {
        const number = (paymentNumber += 1);
        return tx.payment.create({
          data: {
            organizationId: organization.id,
            number,
            direction: options.direction,
            method: PaymentMethod.BANK_TRANSFER,
            date: options.date,
            amount: new Prisma.Decimal(options.amount),
            invoiceId: options.invoiceId,
            billId: options.billId,
            memo: options.memo,
            accountId: accountId('1010'),
          },
        });
      };

      const createInvoice = async (options: {
        contact: string;
        issueDate: Date;
        dueDate: Date;
        status: InvoiceStatus;
        lines: { account: string; description: string; quantity: number; price: number }[];
        payment?: { amount: number; date: Date };
      }) => {
        const contact = contacts[options.contact];
        const number = (invoiceNumber += 1);
        const prepared = options.lines.map((line, index) => ({
          accountId: accountId(line.account),
          description: line.description,
          quantity: new Prisma.Decimal(line.quantity),
          unitPrice: new Prisma.Decimal(line.price),
          amount: new Prisma.Decimal(line.quantity * line.price).toDecimalPlaces(2),
          position: index,
        }));
        const total = prepared.reduce((sum, line) => sum.plus(line.amount), new Prisma.Decimal(0));

        const invoice = await tx.invoice.create({
          data: {
            organizationId: organization.id,
            number,
            contactId: contact.id,
            issueDate: options.issueDate,
            dueDate: options.dueDate,
            status: options.status,
            subtotal: total,
            total,
            postedAt: options.status === InvoiceStatus.DRAFT ? null : options.issueDate,
            lines: { create: prepared },
          },
        });

        const docNumber = formatDocNumber('INV', number);
        if (options.status !== InvoiceStatus.DRAFT) {
          await createEntry(
            options.issueDate,
            `Invoice ${docNumber} · ${contact.name}`,
            [
              { account: '1100', description: `Invoice ${docNumber}`, debit: total },
              ...prepared.map((line) => ({
                account: accounts.find((account) => account.id === line.accountId)!.code,
                description: line.description,
                credit: line.amount,
              })),
            ],
            {
              source: JournalSource.INVOICE,
              invoiceId: invoice.id,
              reference: docNumber,
            },
          );
        }

        if (options.payment) {
          const payment = await createPayment({
            direction: PaymentDirection.RECEIPT,
            date: options.payment.date,
            amount: options.payment.amount,
            invoiceId: invoice.id,
          });
          const paymentDoc = formatDocNumber('PMT', payment.number);
          await createEntry(
            options.payment.date,
            `Receipt ${paymentDoc} · Invoice ${docNumber} · ${contact.name}`,
            [
              {
                account: '1010',
                description: `Receipt for ${docNumber}`,
                debit: options.payment.amount,
              },
              {
                account: '1100',
                description: `Receipt for ${docNumber}`,
                credit: options.payment.amount,
              },
            ],
            { source: JournalSource.PAYMENT, paymentId: payment.id },
          );
        }

        return invoice;
      };

      const createBill = async (options: {
        contact: string;
        billDate: Date;
        dueDate: Date;
        status: BillStatus;
        lines: { account: string; description: string; quantity: number; price: number }[];
        payment?: { amount: number; date: Date };
      }) => {
        const contact = contacts[options.contact];
        const number = (billNumber += 1);
        const prepared = options.lines.map((line, index) => ({
          accountId: accountId(line.account),
          description: line.description,
          quantity: new Prisma.Decimal(line.quantity),
          unitPrice: new Prisma.Decimal(line.price),
          amount: new Prisma.Decimal(line.quantity * line.price).toDecimalPlaces(2),
          position: index,
        }));
        const total = prepared.reduce((sum, line) => sum.plus(line.amount), new Prisma.Decimal(0));

        const bill = await tx.bill.create({
          data: {
            organizationId: organization.id,
            number,
            contactId: contact.id,
            billDate: options.billDate,
            dueDate: options.dueDate,
            status: options.status,
            subtotal: total,
            total,
            postedAt: options.status === BillStatus.DRAFT ? null : options.billDate,
            lines: { create: prepared },
          },
        });

        const docNumber = formatDocNumber('BILL', number);
        if (options.status !== BillStatus.DRAFT) {
          await createEntry(
            options.billDate,
            `Bill ${docNumber} · ${contact.name}`,
            [
              ...prepared.map((line) => ({
                account: accounts.find((account) => account.id === line.accountId)!.code,
                description: line.description,
                debit: line.amount,
              })),
              { account: '2000', description: `Bill ${docNumber}`, credit: total },
            ],
            { source: JournalSource.BILL, billId: bill.id, reference: docNumber },
          );
        }

        if (options.payment) {
          const payment = await createPayment({
            direction: PaymentDirection.DISBURSEMENT,
            date: options.payment.date,
            amount: options.payment.amount,
            billId: bill.id,
          });
          const paymentDoc = formatDocNumber('PMT', payment.number);
          await createEntry(
            options.payment.date,
            `Payment ${paymentDoc} · Bill ${docNumber} · ${contact.name}`,
            [
              {
                account: '2000',
                description: `Payment for ${docNumber}`,
                debit: options.payment.amount,
              },
              {
                account: '1010',
                description: `Payment for ${docNumber}`,
                credit: options.payment.amount,
              },
            ],
            { source: JournalSource.PAYMENT, paymentId: payment.id },
          );
        }

        return bill;
      };

      // Opening capital and equipment purchase
      await createEntry(date(-6, 1), "Owner's initial investment", [
        { account: '1010', description: 'Initial capital', debit: 30000 },
        { account: '3000', description: 'Initial capital', credit: 30000 },
      ]);
      await createEntry(date(-2, 15), 'Equipment purchase — studio cameras', [
        { account: '1500', description: 'Camera and lighting package', debit: 6500 },
        { account: '1010', description: 'Camera and lighting package', credit: 6500 },
      ]);

      // Paid invoices across the last six months
      await createInvoice({
        contact: 'acme',
        issueDate: date(-5, 5),
        dueDate: date(-5, 30),
        status: InvoiceStatus.PAID,
        lines: [
          { account: '4100', description: 'Brand identity design', quantity: 1, price: 3800 },
          { account: '4000', description: 'Print collateral', quantity: 1, price: 1000 },
        ],
        payment: { amount: 4800, date: date(-5, 18) },
      });
      await createInvoice({
        contact: 'globex',
        issueDate: date(-4, 8),
        dueDate: date(-4, 30),
        status: InvoiceStatus.PAID,
        lines: [
          { account: '4100', description: 'Website redesign — phase 1', quantity: 1, price: 3200 },
        ],
        payment: { amount: 3200, date: date(-4, 21) },
      });
      await createInvoice({
        contact: 'acme',
        issueDate: date(-3, 3),
        dueDate: date(-3, 25),
        status: InvoiceStatus.PAID,
        lines: [
          { account: '4100', description: 'Campaign strategy', quantity: 1, price: 5000 },
          { account: '4000', description: 'Photography session', quantity: 2, price: 750 },
        ],
        payment: { amount: 6500, date: date(-3, 16) },
      });
      await createInvoice({
        contact: 'globex',
        issueDate: date(-2, 10),
        dueDate: date(-2, 28),
        status: InvoiceStatus.PAID,
        lines: [
          { account: '4100', description: 'Website redesign — phase 2', quantity: 1, price: 2400 },
        ],
        payment: { amount: 2400, date: date(-2, 20) },
      });
      await createInvoice({
        contact: 'acme',
        issueDate: date(-1, 6),
        dueDate: date(0, 6),
        status: InvoiceStatus.PARTIALLY_PAID,
        lines: [{ account: '4100', description: 'Quarterly retainer', quantity: 1, price: 5200 }],
        payment: { amount: 2000, date: date(-1, 20) },
      });

      // Current activity
      await createInvoice({
        contact: 'globex',
        issueDate: daysAgo(5),
        dueDate: daysFromNow(10),
        status: InvoiceStatus.PAID,
        lines: [
          { account: '4100', description: 'Product launch creative', quantity: 1, price: 2400 },
          { account: '4000', description: 'Social media assets', quantity: 1, price: 500 },
        ],
        payment: { amount: 2900, date: daysAgo(1) },
      });
      await createInvoice({
        contact: 'globex',
        issueDate: daysAgo(12),
        dueDate: daysFromNow(21),
        status: InvoiceStatus.SENT,
        lines: [
          { account: '4100', description: 'Motion design package', quantity: 1, price: 3800 },
        ],
      });
      await createInvoice({
        contact: 'initech',
        issueDate: daysAgo(25),
        dueDate: daysAgo(10),
        status: InvoiceStatus.SENT,
        lines: [{ account: '4100', description: 'Landing page design', quantity: 1, price: 2750 }],
      });
      await createInvoice({
        contact: 'initech',
        issueDate: daysAgo(1),
        dueDate: daysFromNow(30),
        status: InvoiceStatus.DRAFT,
        lines: [
          { account: '4100', description: 'Design discovery workshop', quantity: 1, price: 1500 },
        ],
      });

      // Recurring bills
      for (let offset = -4; offset <= 0; offset += 1) {
        const isPaid = offset < 0;
        await createBill({
          contact: 'rent',
          billDate: date(offset, 1),
          dueDate: date(offset, 15),
          status: isPaid ? BillStatus.PAID : BillStatus.RECEIVED,
          lines: [{ account: '5200', description: 'Studio rent', quantity: 1, price: 2400 }],
          payment: isPaid ? { amount: 2400, date: date(offset, 10) } : undefined,
        });
      }

      for (let offset = -3; offset <= 0; offset += 1) {
        const isPaid = offset < 0;
        await createBill({
          contact: 'cloud',
          billDate: date(offset, 3),
          dueDate: date(offset, 20),
          status: isPaid ? BillStatus.PAID : BillStatus.RECEIVED,
          lines: [
            { account: '5400', description: 'CloudHost creative suite', quantity: 1, price: 249 },
            { account: '5400', description: 'Cloud storage', quantity: 1, price: 100 },
          ],
          payment: isPaid ? { amount: 349, date: date(offset, 12) } : undefined,
        });
      }

      await createBill({
        contact: 'utilities',
        billDate: date(-1, 8),
        dueDate: date(-1, 24),
        status: BillStatus.PAID,
        lines: [{ account: '5500', description: 'Electricity and water', quantity: 1, price: 210 }],
        payment: { amount: 210, date: date(-1, 20) },
      });

      await createBill({
        contact: 'ads',
        billDate: daysAgo(9),
        dueDate: daysFromNow(21),
        status: BillStatus.PARTIALLY_PAID,
        lines: [
          {
            account: '5100',
            description: 'Sponsored newsletter campaign',
            quantity: 1,
            price: 1200,
          },
        ],
        payment: { amount: 600, date: daysAgo(2) },
      });

      await createBill({
        contact: 'staples',
        billDate: daysAgo(3),
        dueDate: daysFromNow(27),
        status: BillStatus.DRAFT,
        lines: [
          { account: '5600', description: 'Printer paper and supplies', quantity: 1, price: 480 },
        ],
      });

      // Manual journal entries
      await createEntry(date(-1, 28), 'Monthly equipment depreciation', [
        { account: '6000', description: 'Depreciation — cameras', debit: 450 },
        { account: '1600', description: 'Depreciation — cameras', credit: 450 },
      ]);
      await createEntry(
        daysAgo(2),
        'Accrued advertising expense (draft)',
        [
          { account: '5100', description: 'Campaign production accrual', debit: 750 },
          { account: '2000', description: 'Campaign production accrual', credit: 750 },
        ],
        { status: EntryStatus.DRAFT },
      );

      await tx.counter.createMany({
        data: [
          { organizationId: organization.id, key: 'journal', value: journalNumber },
          { organizationId: organization.id, key: 'invoice', value: invoiceNumber },
          { organizationId: organization.id, key: 'bill', value: billNumber },
          { organizationId: organization.id, key: 'payment', value: paymentNumber },
        ],
      });
    },
    { timeout: 120_000 },
  );

  console.log('');
  console.log('  Ledgerly demo data is ready.');
  console.log('  ------------------------------------');
  console.log(`  Email:    ${DEMO_EMAIL}`);
  console.log(`  Password: ${DEMO_PASSWORD}`);
  console.log('  Company:  Northwind Studio');
  console.log('');
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
