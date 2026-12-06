# Contributing to Ledgerly

Thanks for helping improve Ledgerly. This guide covers the local workflow, conventions and what a good pull request looks like.

## Code of conduct

Be kind, assume good intent, and keep discussion focused on the work. Harassment or discrimination is not tolerated.

## Development setup

```bash
git clone <your-fork-url> ledgerly
cd ledgerly
npm install
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env
docker compose up -d          # or use a local PostgreSQL 17
npm run db:migrate
npm run db:seed
npm run dev
```

The web app runs on <http://localhost:5173> and the API on <http://localhost:3000/api> with Swagger at `/api/docs`.

## Project conventions

### Backend (`apps/api`)

- One Nest module per domain (`accounts`, `invoices`, `reports`, …) with controller, service and DTOs.
- Organization scoping is mandatory. Every accounting query filters by `organizationId` from the route.
- Validate input with `class-validator` DTOs; never trust client-supplied totals.
- Money is `Prisma.Decimal` (`Decimal(18,2)`). Never use floats for amounts.
- Date-only values use `toDateOnly()` / `todayDateOnly()` from `src/common/utils.ts`.
- Posting happens inside `prisma.$transaction`, together with document numbering and journal creation.
- Posted journal entries are immutable. Corrections are new entries, not edits.

### Frontend (`apps/web`)

- Function components and hooks only; no class components.
- Server state goes through TanStack Query with query keys scoped by organization id.
- Reuse the UI kit in `src/components/ui` instead of adding a component library.
- Use `api()` from `src/lib/api.ts` for requests and `formatMoney` / `formatDate` for display.
- Keep pages responsive and keyboard accessible; every icon-only button needs an `aria-label`.
- Currency amounts are strings/decimals from the API — format at render time, never do arithmetic on floats.

### Style

Prettier handles formatting:

```bash
npm run format
```

Use TypeScript strictly. Avoid `any`; prefer explicit types from `src/lib/types.ts` on the client and Prisma types on the server.

## Checks before opening a pull request

```bash
npm run typecheck
npm test
npm run build
```

All three must pass. CI runs the same checks plus a migration against a fresh PostgreSQL service.

## Database changes

1. Edit `apps/api/prisma/schema.prisma`.
2. Create a migration:

   ```bash
   npm run db:migrate -- --name describe_the_change
   ```

3. Update `apps/api/prisma/seed.ts` if the demo data should cover the change.
4. Commit both the schema and the generated migration folder.

Never edit an applied migration; add a new one.

## Commit messages

Use short, imperative subjects:

```
Add bill payment allocation
Fix trial balance rounding
Document report query parameters
```

Reference issues in the body when relevant (`Closes #42`).

## Pull requests

- Keep changes focused; split unrelated refactors into separate PRs.
- Describe the problem, the approach, and how you verified it.
- Include screenshots for UI changes.
- Call out migrations or breaking API changes explicitly.

## Reporting bugs

Open an issue with:

- What you expected and what happened
- Steps to reproduce
- Browser/OS and Node version
- API response or console error if available
- Whether it reproduces on the seeded demo data

## Security

Do not open public issues for security vulnerabilities. Report them privately to the maintainers with reproduction details and affected versions.
