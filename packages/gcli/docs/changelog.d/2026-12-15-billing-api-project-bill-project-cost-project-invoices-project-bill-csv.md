## 2026-12-15 - billing-api: project:bill, project:cost, project:invoices, project:bill:csv (plan 68)

**Feature:** billing-api · **Type:** feat

Workstream 4 of graphql-server `docs/plans/68-platform-api-keys-sdk-and-billing.md` (contract V4, V7).

- New area `src/commands/billing/` (`index.ts`, `billing.ts`), API calls in
  `src/services/platform-api.ts` (`BillingApi`).
- `project:bill [--month YYYY-MM] [--rows] [--json]` (`projectBill`):
  summary (period, plan + add-ons, month to date, forecast, spend limit and
  % used, markup / credits / tax when not 0, currency, paused), sections
  table with share, `--rows` every item, included-vs-used table.
- `project:cost --daily [--from --to] [--fill-days] | --monthly [--months
  N]` (`projectCostDaily` / `projectCostMonthly`): one column per section;
  the currency comes from one `projectBill` request (skipped with `--json`).
  Max 400 days, months 1-24, checked before any request.
- `project:invoices [--limit] [--after] [--json]` (`projectInvoices`),
  next-page cursor printed.
- `project:bill:csv --group-by day|month|section|service [--from --to]
  [--out file]` (`projectBillCsv`): the server's CSV as is.
- Arguments of the billing operations are written as inline GraphQL
  literals (`inlineArgs`), only the ones given: the gcli cannot know if the
  server declares an argument `String` or `String!`, and a literal fits
  both (a variable of the wrong nullability fails validation).
- **Test:** `npx jest test/token-billing-p68.spec.ts` (billing half: flag
  validation, inline arguments, summary / section / item / included rows,
  CSV to stdout and `--out`).
- **Debug:** `Cannot query field "projectBill" on type "Query"` = the
  server without plan 68 V4 (or the gateway not restarted). A
  `ci-token-missing-scope` error on these commands = the key lacks
  `billing:read`. Wrong amounts are the server's (`projectBill` reuses
  spend-limit / invoice services); compare with `--json`.
- **Verification:** jest 49 suites / 389 tests green (24 new), `tsc --noEmit` and
  eslint clean, bundle built and `project:bill|cost|invoices|bill:csv
  --help` checked.
