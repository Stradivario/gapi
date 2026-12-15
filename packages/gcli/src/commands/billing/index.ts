import { Command } from 'commander';

import { lazy } from '~/helpers';

/** The project's bill, cost history and invoices (graphql-server plan 68 V4). */
export function registerBillingCommands(program: Command) {
  program
    .command('project:bill')
    .description(
      "What the project costs this month (or --month): sections, what the plan includes vs what is used, month to date, forecast, spend limit - amounts as you pay them, in the bill's currency",
    )
    .option('-p, --project <project>')
    .option(
      '--month <YYYY-MM>',
      'A past month, e.g. 2026-11 (default: this month)',
    )
    .option(
      '--rows',
      'Every item of every section (lambda, plugin, cluster, ...)',
    )
    .option('--json', 'Print the bill as JSON')
    .action(lazy(() => import('./billing').then((m) => m.bill)));

  program
    .command('project:cost')
    .description(
      'The cost per day (--daily, the default) or per month (--monthly), split by section',
    )
    .option('-p, --project <project>')
    .option('--daily', 'One row per day (default)')
    .option(
      '--monthly',
      'One row per month: closed months from invoices + this month',
    )
    .option(
      '--from <date>',
      'With --daily: first day, e.g. 2026-12-01 (up to 400 days)',
    )
    .option('--to <date>', 'With --daily: last day')
    .option('--fill-days', 'With --daily: include days without cost (0)')
    .option(
      '--months <n>',
      'With --monthly: how many months, 1-24 (default 12)',
    )
    .option('--json', 'Print the rows as JSON')
    .action(lazy(() => import('./billing').then((m) => m.cost)));

  program
    .command('project:invoices')
    .description(
      "The project's invoices: number, period, status, total, PDF link",
    )
    .option('-p, --project <project>')
    .option('--limit <n>', 'How many, 1-100')
    .option('--after <cursor>', 'The next page (printed under the table)')
    .option('--json', 'Print the page as JSON')
    .action(lazy(() => import('./billing').then((m) => m.invoices)));

  program
    .command('project:bill:csv')
    .description(
      'The cost as CSV (spreadsheet-safe) - to stdout for piping, or --out to a file',
    )
    .option('-p, --project <project>')
    .option('--group-by <by>', 'day | month | section | service (default day)')
    .option('--from <date>', 'First day, e.g. 2026-12-01')
    .option('--to <date>', 'Last day')
    .option('--out <file>', 'Write to this file instead of stdout')
    .action(lazy(() => import('./billing').then((m) => m.billCsv)));
}
