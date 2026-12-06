# Ledgerly

**Open-source double-entry accounting for modern teams.**

Ledgerly is a full-stack accounting application with a real double-entry ledger underneath. Every invoice, bill, payment and manual journal entry posts balanced debits and credits — then flows straight into the profit & loss, balance sheet, trial balance and general ledger.

![Dashboard](docs/screenshots/dashboard.jpg)

## Features

- **Double-entry journal** — every posting is validated to balance before it is committed, and posted entries are immutable.
- **Chart of accounts** — grouped by type (asset, liability, equity, revenue, expense) with live balances and a starter chart created for each new organization.
- **Invoices** — draft, send, edit while draft, void, and record full or partial payments. Sending an invoice debits accounts receivable and credits revenue.
- **Bills** — draft, receive, edit while draft, void, and pay. Receiving a bill debits expenses and credits accounts payable.
- **Payments** — receipts and disbursements with cash/bank account selection, reference numbers and automatic status updates.
- **Contacts** — customers and vendors, searchable, with per-contact document counts.
- **Financial reports** — profit & loss, balance sheet (with balance check), trial balance and a running-balance general ledger, all printable.
- **Dashboard** — cash, receivables, payables, overdue invoices, cash-flow chart and recent activity.
- **Multi-tenant organizations** — switch between organizations; each has its own chart of accounts, settings, documents and numbering.
- **Team roles** — Owner, Admin, Accountant and Viewer permissions enforced on the API.
- **JWT authentication** — email/password accounts with bcrypt hashing and scoped access tokens.

| Invoices                                   | General ledger                           |
| ------------------------------------------ | ---------------------------------------- |
| ![Invoices](docs/screenshots/invoices.jpg) | ![Journal](docs/screenshots/journal.jpg) |

| Profit & loss                                            | Balance sheet                                        |
| -------------------------------------------------------- | ---------------------------------------------------- |
| ![Profit and loss](docs/screenshots/profit-and-loss.jpg) | ![Balance sheet](docs/screenshots/balance-sheet.jpg) |

## Tech stack

| Layer    | Choice                                                                              |
| -------- | ----------------------------------------------------------------------------------- |
| Frontend | React 19, Vite, TypeScript, Tailwind CSS v4, TanStack Query, React Router, Recharts |
| Backend  | NestJS 12, Prisma 6, Passport JWT, class-validator, Swagger                         |
| Database | PostgreSQL 17                                                                       |
| Monorepo | npm workspaces                                                                      |
| Tooling  | Prettier, Jest, GitHub Actions                                                      |

## Project layout

```
ledgerly/
├── apps/
│   ├── api/                 NestJS REST API
│   │   ├── prisma/          Schema, migrations and demo seed
│   │   ├── src/             Auth, organizations, accounts, contacts,
│   │   │                    journal, invoices, bills, payments, reports
│   │   └── test/            API test setup
│   └── web/                 React + Vite client
│       └── src/
│           ├── components/  App shell, document forms, UI kit
│           ├── context/     Auth and organization providers
│           ├── lib/         API client, types, formatting
│           └── pages/       Every screen in the app
├── docs/screenshots/
├── docker-compose.yml       PostgreSQL for local development
└── .github/workflows/ci.yml
```

## Getting started

### Prerequisites

- Node.js **20+** (22 recommended — see `.nvmrc`)
- PostgreSQL **17** (or Docker)
- npm **10+**

### 1. Install dependencies

```bash
npm install
```

### 2. Start PostgreSQL

With Docker:

```bash
docker compose up -d
```

Or use a local PostgreSQL instance and create two databases:

```bash
createdb ledgerly
createdb ledgerly_test
```

### 3. Configure environment

```bash
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env
```

Edit `apps/api/.env` if your database credentials differ:

```dotenv
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/ledgerly?schema=public"
JWT_SECRET="replace-with-a-long-random-string"
JWT_EXPIRES_IN="7d"
PORT=3000
CORS_ORIGIN="http://localhost:5173"
```

`apps/web/.env` points the client at the API:

```dotenv
VITE_API_URL="http://localhost:3000/api"
```

### 4. Migrate and seed

```bash
npm run db:migrate
npm run db:seed
```

The seed creates a demo organization with a full chart of accounts, contacts, invoices, bills, payments and six months of journal entries.

**Demo login:** `demo@ledgerly.dev` / `demo1234`

### 5. Run both apps

```bash
npm run dev
```

- Web app: <http://localhost:5173>
- API: <http://localhost:3000/api>
- Swagger docs: <http://localhost:3000/api/docs>

> If port 3000 is taken, change `PORT` in `apps/api/.env` and `VITE_API_URL` in `apps/web/.env` together.

## Scripts

| Command              | Description                          |
| -------------------- | ------------------------------------ |
| `npm run dev`        | Run API and web concurrently         |
| `npm run build`      | Build both workspaces                |
| `npm run typecheck`  | Type-check API and web               |
| `npm test`           | Run API unit tests                   |
| `npm run format`     | Format the repo with Prettier        |
| `npm run db:migrate` | Create/apply a development migration |
| `npm run db:deploy`  | Apply migrations in production       |
| `npm run db:seed`    | Seed demo data                       |
| `npm run db:studio`  | Open Prisma Studio                   |

## How the accounting works

Ledgerly is not a CRUD app with a ledger bolted on. The ledger is the source of truth:

- **Invoices** post when sent: debit accounts receivable, credit each revenue line.
- **Bills** post when received: debit each expense line, credit accounts payable.
- **Payments** post against cash/bank: debit cash and credit AR for receipts; debit AP and credit cash for disbursements.
- **Manual journal entries** require at least two lines and equal debits and credits.
- **Reports** are computed from posted journal lines only. Draft documents never affect the books.
- **Document numbers** (`INV-0001`, `BILL-0001`, `JE-0001`) are generated atomically per organization.
- **Money** is stored as `Decimal(18,2)` — never floating point.
- **Dates** are stored as date-only values so time zones cannot shift a posting into another period.

Default AR and AP accounts are configurable per organization under **Settings → Accounting**.

## Roles

| Role       | Access                                                          |
| ---------- | --------------------------------------------------------------- |
| Owner      | Everything, including managing owners and organization settings |
| Admin      | Settings, team and all accounting data                          |
| Accountant | Create and post documents and journal entries                   |
| Viewer     | Read-only access to documents and reports                       |

## API

The REST API is documented with Swagger at `/api/docs`. All accounting routes are scoped to an organization:

```
/api/auth/*                                   register, login, profile
/api/organizations                            list, create
/api/organizations/:orgId/settings            default AR/AP accounts
/api/organizations/:orgId/members             team management
/api/organizations/:orgId/accounts            chart of accounts
/api/organizations/:orgId/contacts            customers and vendors
/api/organizations/:orgId/journal-entries     double-entry journal
/api/organizations/:orgId/invoices            invoices and posting
/api/organizations/:orgId/bills               bills and posting
/api/organizations/:orgId/payments            receipts and disbursements
/api/organizations/:orgId/reports/*           P&L, balance sheet, trial balance, ledger
/api/organizations/:orgId/dashboard           summary metrics
```

Every request except auth and health requires `Authorization: Bearer <token>`.

## Production notes

- Run `npm run db:deploy` to apply migrations, then `npm run build` and start the API with `npm run start -w apps/api`.
- Serve `apps/web/dist` from any static host and set `VITE_API_URL` at build time.
- Use a strong `JWT_SECRET`, restrict `CORS_ORIGIN`, and run PostgreSQL with backups.
- Put the API behind HTTPS; tokens are bearer tokens valid for `JWT_EXPIRES_IN`.

## Contributing

Contributions are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) for the local workflow, coding conventions and pull-request checklist.

## License

[MIT](LICENSE) © Ledgerly contributors
