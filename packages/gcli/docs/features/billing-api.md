# billing-api (gcli slice)

**Canonical doc:** graphql-server (plan 68 V4,
`docs/plans/68-platform-api-keys-sdk-and-billing.md`) · **Since:** 2026-12-15

The project's bill and cost history from the terminal. Amounts are what the
customer pays (with markup), in the bill's currency. Works with a `gcli
login` user (project member) or an API key with `billing:read`.

| Command | Operation | Shows |
|---|---|---|
| `project:bill [--month YYYY-MM] [--rows] [--json]` | `projectBill` | summary (period, plan + add-ons, month to date, forecast, spend limit + % used, markup / credits / tax, currency, paused), sections, `--rows` items, included vs used |
| `project:cost --daily [--from --to] [--fill-days]` | `projectCostDaily` | one row per day, a column per section (max 400 days) |
| `project:cost --monthly [--months N]` | `projectCostMonthly` | one row per month (1-24), invoice status |
| `project:invoices [--limit] [--after] [--json]` | `projectInvoices` | number, period, status, total, PDF link, next cursor |
| `project:bill:csv --group-by day\|month\|section\|service [--from --to] [--out file]` | `projectBillCsv` | the server's CSV as is |

## Files

- `src/commands/billing/index.ts` - registration and help.
- `src/commands/billing/billing.ts` - flag checks (`checkMonth`,
  `costQuery`, `csvQuery`) and row builders (`billSummary`,
  `billSectionRows`, `billItemRows`, `includedRows`, `dailyRows`,
  `monthlyRows`, `invoiceRows`).
- `src/services/platform-api.ts` - `BillingApi`; arguments are inline
  GraphQL literals (`inlineArgs`) so the nullability of the server's
  optional arguments does not matter.

## How to test

`npx jest test/token-billing-p68.spec.ts`. Live: `gcli project:bill`,
`gcli project:cost --daily --from 2026-12-01 --fill-days`.

## How to debug

- `Cannot query field "projectBill"` = server without plan 68 V4, or the
  gateway was not restarted after the deploy.
- `ci-token-missing-scope` = the API key has no `billing:read`.
- `project:cost` prints plain numbers (no currency sign) when the bill has
  no currency; `--json` skips the currency request.
