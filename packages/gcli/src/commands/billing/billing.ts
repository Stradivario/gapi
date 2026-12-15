import { writeFile } from 'node:fs/promises';

import { defer, lastValueFrom } from 'rxjs';
import { map, switchMap, tap } from 'rxjs/operators';

import { parseProjectId } from '~/helpers';
import {
  BillingApi,
  CostDay,
  CostMonth,
  InvoiceRow,
  ProjectBill,
} from '~/services/platform-api';
import { ui } from '~/services/ui';

import { count, intFlag, money } from '../agent/shared';

/* --------------------------------------------------------------- flags */

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const GROUP_BY = ['day', 'month', 'section', 'service'];

export const checkMonth = (value?: string) => {
  if (value !== undefined && !MONTH.test(value)) {
    throw new Error('--month is YYYY-MM, e.g. --month 2026-11');
  }
  return value;
};

export const checkDay = (value: string | undefined, flag: string) => {
  if (
    value !== undefined &&
    (!/^\d{4}-\d{2}-\d{2}/.test(value) || Number.isNaN(Date.parse(value)))
  ) {
    throw new Error(`${flag} is a date, e.g. ${flag} 2026-12-01`);
  }
  return value;
};

const pct = (n?: number | null) =>
  n === null || n === undefined ? '' : `${Math.round(Number(n))} %`;

/** Section columns in a stable order: the bill's kinds as they come. */
const sectionColumns = (
  rows: { sections?: { kind: string }[] | null }[],
): string[] => [
  ...new Set(rows.flatMap((r) => (r.sections ?? []).map((s) => s.kind))),
];

const sectionCells = (
  sections: { kind: string; amount?: number | null }[] | null | undefined,
  kinds: string[],
  currency?: string | null,
) =>
  Object.fromEntries(
    kinds.map((k) => {
      const s = (sections ?? []).find((x) => x.kind === k);
      return [k, s ? money(s.amount, currency) : ''];
    }),
  );

/* ----------------------------------------------------------- project:bill */

export const billSummary = (
  bill: ProjectBill,
): [string, string | null | undefined][] => {
  const c = bill.currency;
  const plan = bill.plan;
  const limit =
    bill.spendLimit !== null && bill.spendLimit !== undefined
      ? `${money(bill.spendLimit, c)}${bill.usedPercent != null ? ` (${pct(bill.usedPercent)} used)` : ''}`
      : null;
  const nonZero = (n?: number | null) => (n ? money(n, c) : null);
  return [
    ['Period', `${bill.periodStart ?? '?'} - ${bill.periodEnd ?? '?'} (UTC)`],
    [
      'Plan',
      plan
        ? `${plan.name ?? plan.tierKey ?? '?'} - ${money(plan.monthlyFee, c)} / month${(plan.addons ?? []).length ? ` + ${(plan.addons ?? []).map((a) => `${a.name ?? a.key} ${money(a.amount, c)}`).join(', ')}` : ''}`
        : null,
    ],
    ['Month to date', money(bill.monthToDate, c)],
    ['Forecast', money(bill.forecast, c)],
    ['Spend limit', limit],
    ['Markup', nonZero(bill.markupAmount)],
    ['Credits', bill.creditsAmount ? `-${money(bill.creditsAmount, c)}` : null],
    ['Tax', nonZero(bill.taxAmount)],
    ['Currency', c ?? null],
    ['Paused', bill.paused ? 'yes - the spend limit was reached' : null],
  ];
};

export const billSectionRows = (bill: ProjectBill) => {
  const total = (bill.sections ?? []).reduce(
    (sum, s) => sum + Number(s.amount ?? 0),
    0,
  );
  return (bill.sections ?? []).map((s) => ({
    section: s.kind,
    amount: money(s.amount, bill.currency),
    share: total > 0 ? pct((Number(s.amount ?? 0) / total) * 100) : '',
    items: count((s.rows ?? []).length),
  }));
};

export const billItemRows = (bill: ProjectBill) =>
  (bill.sections ?? []).flatMap((s) =>
    (s.rows ?? []).map((r) => ({
      section: s.kind,
      product: r.product ?? '',
      name: r.name ?? '',
      quantity: r.quantity ?? '',
      unit: r.unit ?? '',
      'unit price':
        r.unitPrice != null ? money(r.unitPrice, bill.currency) : '',
      amount: money(r.amount, bill.currency),
    })),
  );

export const includedRows = (bill: ProjectBill) =>
  (bill.included ?? []).map((i) => ({
    resource: i.resource,
    included: `${count(i.included)} ${i.unit ?? ''}`.trim(),
    used: `${count(i.used)} ${i.unit ?? ''}`.trim(),
    'used %': i.included ? pct((Number(i.used ?? 0) / i.included) * 100) : '',
  }));

/**
 * `gcli project:bill [--month YYYY-MM]` - what the project costs this month
 * (or a given one): sections, what the plan includes and what is used,
 * month to date and the forecast, in the bill's currency (plan 68 V4).
 */
export const bill = (cmd: {
  project?: string;
  month?: string;
  rows?: boolean;
  json?: boolean;
}) => {
  const month = checkMonth(cmd.month);
  return lastValueFrom(
    parseProjectId(cmd.project).pipe(
      switchMap((projectId) => BillingApi.bill(projectId, month)),
      tap((b) => {
        if (cmd.json) return ui.print(JSON.stringify(b, null, 2));
        const report = b ?? {};
        ui.summary(billSummary(report));
        ui.print('');
        const sections = billSectionRows(report);
        if (sections.length) ui.table(sections);
        else ui.info('Nothing billed in this period yet', 'bill');
        if (cmd.rows) {
          const items = billItemRows(report);
          if (items.length) {
            ui.print('');
            ui.table(items);
          }
        }
        const included = includedRows(report);
        if (included.length) {
          ui.print('');
          ui.table(included);
        }
        if (!cmd.rows && sections.length) {
          ui.info(
            '--rows for every item (lambda, plugin, cluster...), project:cost --daily for the days',
            'bill',
          );
        }
      }),
    ),
  );
};

/* ----------------------------------------------------------- project:cost */

export const dailyRows = (days: CostDay[], currency?: string | null) => {
  const kinds = sectionColumns(days);
  return days.map((d) => ({
    day: d.date,
    total: money(d.total, currency),
    ...sectionCells(d.sections, kinds, currency),
  }));
};

export const monthlyRows = (months: CostMonth[], currency?: string | null) => {
  const kinds = sectionColumns(months);
  return months.map((m) => ({
    month: m.month,
    total: money(m.total, currency),
    invoice: m.invoiceStatus ?? 'open',
    ...sectionCells(m.sections, kinds, currency),
  }));
};

export interface CostFlags {
  project?: string;
  daily?: boolean;
  monthly?: boolean;
  from?: string;
  to?: string;
  fillDays?: boolean;
  months?: string;
  json?: boolean;
}

/** Flags -> what to ask (sync: a bad flag throws before any request). */
export const costQuery = (cmd: CostFlags) => {
  if (cmd.daily && cmd.monthly)
    throw new Error('--daily or --monthly, not both');
  const monthly = !!cmd.monthly;
  if (monthly && (cmd.from || cmd.to || cmd.fillDays)) {
    throw new Error('--from / --to / --fill-days go with --daily');
  }
  if (!monthly && cmd.months !== undefined) {
    throw new Error('--months goes with --monthly');
  }
  const from = checkDay(cmd.from, '--from');
  const to = checkDay(cmd.to, '--to');
  if (from && to && Date.parse(from) > Date.parse(to)) {
    throw new Error('--from is after --to');
  }
  if (from && to && (Date.parse(to) - Date.parse(from)) / 86_400_000 > 400) {
    throw new Error('At most 400 days per request - narrow --from / --to');
  }
  return {
    monthly,
    months: intFlag(cmd.months, '--months', 1, 24),
    from,
    to,
    fillDays: cmd.fillDays ? true : undefined,
  };
};

/**
 * `gcli project:cost --daily [--from --to] | --monthly [--months N]` - the
 * project's cost per day or per month, split by section (plan 68 V4). The
 * currency comes from the bill (one request) - the cost rows carry none.
 */
export const cost = (cmd: CostFlags) => {
  const q = costQuery(cmd);
  return lastValueFrom(
    parseProjectId(cmd.project).pipe(
      switchMap((projectId) =>
        q.monthly
          ? BillingApi.monthly({ projectId, months: q.months }).pipe(
              map((rows) => ({
                projectId,
                rows: rows as (CostDay | CostMonth)[],
              })),
            )
          : BillingApi.daily({
              projectId,
              from: q.from,
              to: q.to,
              fillDays: q.fillDays,
            }).pipe(
              map((rows) => ({
                projectId,
                rows: rows as (CostDay | CostMonth)[],
              })),
            ),
      ),
      switchMap(({ projectId, rows }) =>
        cmd.json
          ? defer(() => [{ rows, currency: null as string | null | undefined }])
          : BillingApi.bill(projectId).pipe(
              map((b) => ({ rows, currency: b?.currency })),
            ),
      ),
      tap(({ rows, currency }) => {
        if (cmd.json) return ui.print(JSON.stringify(rows, null, 2));
        if (!rows.length) return ui.info('No cost in this period', 'cost');
        const total = rows.reduce((s, r) => s + Number(r.total ?? 0), 0);
        ui.table(
          q.monthly
            ? monthlyRows(rows as CostMonth[], currency)
            : dailyRows(rows as CostDay[], currency),
        );
        ui.summary([
          ['Total', money(total, currency)],
          [q.monthly ? 'Months' : 'Days', count(rows.length)],
        ]);
      }),
    ),
  );
};

/* ------------------------------------------------------- project:invoices */

export const invoiceRows = (items: InvoiceRow[]) =>
  items.map((i) => ({
    number: i.number ?? i.id,
    period: `${(i.periodStart ?? '').slice(0, 10)} - ${(i.periodEnd ?? '').slice(0, 10)}`,
    status: i.status ?? '',
    total: money(i.total, i.currency),
    issued: (i.issuedAt ?? '').slice(0, 10),
    paid: (i.paidAt ?? '').slice(0, 10),
    pdf: i.pdfUrl ?? '',
  }));

/** `gcli project:invoices` - the project's invoices, newest first (plan 68 V4). */
export const invoices = (cmd: {
  project?: string;
  limit?: string;
  after?: string;
  json?: boolean;
}) => {
  const limit = intFlag(cmd.limit, '--limit', 1, 100);
  return lastValueFrom(
    parseProjectId(cmd.project).pipe(
      switchMap((projectId) =>
        BillingApi.invoices({ projectId, limit, after: cmd.after }),
      ),
      tap((page) => {
        if (cmd.json) return ui.print(JSON.stringify(page, null, 2));
        if (!page.items.length) return ui.info('No invoices yet', 'invoices');
        ui.table(invoiceRows(page.items));
        if (page.nextCursor) {
          ui.info(
            `More: gcli project:invoices --after ${page.nextCursor}`,
            'invoices',
          );
        }
      }),
    ),
  );
};

/* ------------------------------------------------------ project:bill:csv */

export const csvQuery = (cmd: {
  groupBy?: string;
  from?: string;
  to?: string;
}) => {
  const groupBy = cmd.groupBy ?? 'day';
  if (!GROUP_BY.includes(groupBy)) {
    throw new Error(`--group-by is ${GROUP_BY.join(' | ')}`);
  }
  return {
    groupBy,
    from: checkDay(cmd.from, '--from'),
    to: checkDay(cmd.to, '--to'),
  };
};

/**
 * `gcli project:bill:csv --group-by day|month|section|service [--out file]` -
 * the server's CSV as is (CRLF, formula-safe), to stdout for piping or to a
 * file.
 */
export const billCsv = (cmd: {
  project?: string;
  groupBy?: string;
  from?: string;
  to?: string;
  out?: string;
}) => {
  const q = csvQuery(cmd);
  return lastValueFrom(
    parseProjectId(cmd.project).pipe(
      switchMap((projectId) => BillingApi.csv({ projectId, ...q })),
      map((csv) => String(csv ?? '')),
      switchMap((csv) =>
        cmd.out
          ? defer(() => writeFile(cmd.out!, csv, 'utf8')).pipe(
              tap(() =>
                ui.success(
                  `Saved ${cmd.out} (${count(csv.split(/\r?\n/).filter(Boolean).length)} lines, by ${q.groupBy})`,
                  'bill',
                ),
              ),
            )
          : defer(() => [ui.print(csv.replace(/\r?\n$/, ''))]),
      ),
    ),
  );
};
