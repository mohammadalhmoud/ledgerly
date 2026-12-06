import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Accounting lifecycle (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  const unique = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const email = `e2e-${unique}@ledgerly.test`;
  let token = '';
  let orgId = '';
  let userId = '';

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: true,
      }),
    );
    await app.init();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    if (orgId) {
      await prisma.payment.deleteMany({ where: { organizationId: orgId } });
      await prisma.invoice.deleteMany({ where: { organizationId: orgId } });
      await prisma.bill.deleteMany({ where: { organizationId: orgId } });
      await prisma.journalEntry.deleteMany({ where: { organizationId: orgId } });
      await prisma.contact.deleteMany({ where: { organizationId: orgId } });
      await prisma.organizationSettings.updateMany({
        where: { organizationId: orgId },
        data: { defaultArAccountId: null, defaultApAccountId: null },
      });
      await prisma.account.deleteMany({ where: { organizationId: orgId } });
      await prisma.organization.deleteMany({ where: { id: orgId } });
    }
    if (userId) {
      await prisma.user.deleteMany({ where: { id: userId } });
    }
    await app.close();
  });

  it('registers, posts an invoice, records a payment, balances trial balance, and enforces period locks', async () => {
    const server = app.getHttpServer();

    // 1. Register user + organization
    const registerRes = await request(server)
      .post('/api/auth/register')
      .send({
        name: 'E2E Tester',
        email,
        password: 'e2e-password-123',
        organizationName: `E2E Org ${unique}`,
        currency: 'USD',
      })
      .expect(201);

    token = registerRes.body.accessToken;
    userId = registerRes.body.user.id;
    orgId = registerRes.body.user.memberships[0].organization.id;
    expect(token).toBeTruthy();
    expect(orgId).toBeTruthy();

    const auth = { Authorization: `Bearer ${token}` };

    // 2. Fetch starter accounts (cash/bank + revenue)
    const accountsRes = await request(server)
      .get(`/api/organizations/${orgId}/accounts`)
      .set(auth)
      .expect(200);

    const accounts: Array<{ id: string; code: string; type: string }> =
      accountsRes.body.data ?? accountsRes.body;
    const cashAccount = accounts.find((a) => a.type === 'ASSET' && a.code.startsWith('10'));
    const revenueAccount = accounts.find((a) => a.type === 'REVENUE');
    expect(cashAccount).toBeDefined();
    expect(revenueAccount).toBeDefined();

    // 3. Create a customer contact
    const contactRes = await request(server)
      .post(`/api/organizations/${orgId}/contacts`)
      .set(auth)
      .send({
        name: 'Acme E2E Customer',
        type: 'CUSTOMER',
        email: 'billing@acme.test',
      })
      .expect(201);
    const contactId = contactRes.body.id;

    // 4. Create a draft invoice ($1,200.00)
    const invoiceRes = await request(server)
      .post(`/api/organizations/${orgId}/invoices`)
      .set(auth)
      .send({
        contactId,
        issueDate: '2026-12-01',
        dueDate: '2026-12-31',
        lines: [
          {
            accountId: revenueAccount!.id,
            description: 'Consulting retainer',
            quantity: 12,
            unitPrice: 100,
          },
        ],
      })
      .expect(201);
    const invoiceId = invoiceRes.body.id;
    expect(invoiceRes.body.status).toBe('DRAFT');

    // Draft invoice must not affect trial balance
    const emptyTb = await request(server)
      .get(`/api/organizations/${orgId}/reports/trial-balance`)
      .set(auth)
      .expect(200);
    expect(emptyTb.body.totalDebit).toBe('0.00');
    expect(emptyTb.body.totalCredit).toBe('0.00');
    expect(emptyTb.body.balanced).toBe(true);

    // 5. Send invoice -> posts AR / Revenue journal entry
    const sentRes = await request(server)
      .post(`/api/organizations/${orgId}/invoices/${invoiceId}/send`)
      .set(auth)
      .expect(201);
    expect(sentRes.body.status).toBe('SENT');

    const afterSendTb = await request(server)
      .get(`/api/organizations/${orgId}/reports/trial-balance`)
      .set(auth)
      .expect(200);
    expect(afterSendTb.body.totalDebit).toBe('1200.00');
    expect(afterSendTb.body.totalCredit).toBe('1200.00');
    expect(afterSendTb.body.balanced).toBe(true);

    // 6. Record partial payment ($500.00)
    await request(server)
      .post(`/api/organizations/${orgId}/invoices/${invoiceId}/payments`)
      .set(auth)
      .send({
        date: '2026-12-05',
        amount: 500,
        accountId: cashAccount!.id,
      })
      .expect(201);

    const paidInvoice = await request(server)
      .get(`/api/organizations/${orgId}/invoices/${invoiceId}`)
      .set(auth)
      .expect(200);
    expect(paidInvoice.body.status).toBe('PARTIALLY_PAID');
    expect(paidInvoice.body.amountPaid).toBe('500.00');
    expect(paidInvoice.body.balance).toBe('700.00');

    // 7. Lock period through 2026-12-31 and verify posting inside locked period is rejected
    await request(server)
      .patch(`/api/organizations/${orgId}/settings`)
      .set(auth)
      .send({ booksLockedThrough: '2026-12-31' })
      .expect(200);

    const jeRes = await request(server)
      .post(`/api/organizations/${orgId}/journal-entries`)
      .set(auth)
      .send({
        date: '2026-12-15',
        memo: 'Locked period test',
        lines: [
          { accountId: cashAccount!.id, debit: 50, credit: 0 },
          { accountId: revenueAccount!.id, debit: 0, credit: 50 },
        ],
      })
      .expect(201);

    await request(server)
      .post(`/api/organizations/${orgId}/journal-entries/${jeRes.body.id}/post`)
      .set(auth)
      .expect(400);
  });
});
