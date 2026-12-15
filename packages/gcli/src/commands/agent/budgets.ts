import { lastValueFrom } from 'rxjs';
import { switchMap, tap } from 'rxjs/operators';

import { parseProjectId, projectIdForChange } from '~/helpers';
import {
  AgentBudgetInput,
  AgentBudgetRow,
  AgentsApi,
} from '~/services/agents-api';
import { ui } from '~/services/ui';

import { money, parseTag } from './shared';

/* Customer budgets (plan 67 E): a spend limit per visitor, the default for
   every visitor, or one shared by all conversations with a session tag.
   Amounts are the model's list price in the project's currency. */

const target = (b: AgentBudgetRow) =>
  b.scope === 'default'
    ? 'every visitor'
    : b.scope === 'subject'
      ? `visitor ${b.subject}`
      : `tag ${b.tagKey}=${b.tagValue}`;

const limit = (n?: number | null) => (n == null ? 'no limit' : String(n));

export const listBudgets = (cmd: { project?: string; json?: boolean }) =>
  lastValueFrom(
    parseProjectId(cmd.project).pipe(
      switchMap((projectId) => AgentsApi.budgets(projectId)),
      tap((budgets) => {
        if (cmd.json) return ui.print(JSON.stringify(budgets, null, 2));
        if (!budgets.length)
          return ui.info(
            'No budgets yet - gcli agent:budget:set --default --daily 1',
          );
        ui.table(
          budgets.map((b) => ({
            id: b.id,
            scope: b.scope,
            for: target(b),
            daily: limit(b.daily),
            monthly: limit(b.monthly),
            updated: b.updatedAt ?? '',
          })),
        );
      }),
    ),
  );

/** `--daily 5` -> 5, `--daily none` -> null (no limit), absent -> undefined. */
const amount = (value: string | undefined, flag: string) => {
  if (value === undefined) return undefined;
  if (/^(none|off|-)$/i.test(value.trim())) return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0 || value.trim() === '') {
    throw new Error(`${flag} is an amount >= 0, or none for no limit`);
  }
  return n;
};

export const budgetInput = (cmd: {
  default?: boolean;
  subject?: string;
  tag?: string;
  daily?: string;
  monthly?: string;
}): AgentBudgetInput => {
  const targets = [cmd.default, cmd.subject, cmd.tag].filter(
    (v) => v !== undefined && v !== false,
  );
  if (targets.length !== 1) {
    throw new Error(
      'Give exactly one of --default (every visitor), --subject <id> (one visitor) or --tag key=value (shared by a tag)',
    );
  }
  const daily = amount(cmd.daily, '--daily');
  const monthly = amount(cmd.monthly, '--monthly');
  if (daily === undefined && monthly === undefined) {
    throw new Error('Give --daily and/or --monthly (an amount, or none)');
  }
  const base = { daily, monthly };
  if (cmd.default) return { scope: 'default', ...base };
  if (cmd.subject) return { scope: 'subject', subject: cmd.subject, ...base };
  const [tagKey, tagValue] = parseTag(cmd.tag!);
  return { scope: 'tag', tagKey, tagValue, ...base };
};

export const setBudget = (cmd: {
  project?: string;
  default?: boolean;
  subject?: string;
  tag?: string;
  daily?: string;
  monthly?: string;
  json?: boolean;
}) => {
  const budget = budgetInput(cmd);
  return lastValueFrom(
    projectIdForChange(cmd.project).pipe(
      switchMap((projectId) => AgentsApi.setBudget(projectId, budget)),
      tap((b) => {
        if (cmd.json) return ui.print(JSON.stringify(b, null, 2));
        ui.success(
          `Budget for ${target(b)}: daily ${limit(b.daily)}, monthly ${limit(b.monthly)} (${b.id})`,
          'agent-budget',
        );
      }),
    ),
  );
};

export const deleteBudget = (id: string, cmd: { project?: string }) =>
  lastValueFrom(
    projectIdForChange(cmd.project).pipe(
      switchMap((projectId) => AgentsApi.deleteBudget(projectId, id)),
      tap((ok) =>
        ok
          ? ui.success(`Budget ${id} deleted`, 'agent-budget')
          : ui.warn(`No budget ${id} - gcli agent:budget:list`, 'agent-budget'),
      ),
    ),
  );

/** What a visitor / tag has spent and may still spend now. */
export const budgetStatus = (cmd: {
  project?: string;
  subject?: string;
  tag?: string[];
  json?: boolean;
}) => {
  const tags = (cmd.tag ?? []).length
    ? Object.fromEntries((cmd.tag ?? []).map((t) => parseTag(t)))
    : undefined;
  return lastValueFrom(
    parseProjectId(cmd.project).pipe(
      switchMap((projectId) =>
        AgentsApi.budgetStatus(projectId, cmd.subject, tags),
      ),
      tap((status) => {
        if (cmd.json) return ui.print(JSON.stringify(status, null, 2));
        const c = status?.currency;
        ui.table(
          (status?.windows ?? []).map((w) => ({
            scope: w.scope ?? '',
            for: w.target ?? '',
            period: w.period ?? '',
            spent: money(w.spent, c),
            running: money(w.reserved, c),
            cap: w.cap == null ? 'no limit' : money(w.cap, c),
            remaining: w.remaining == null ? '' : money(w.remaining, c),
          })),
        );
      }),
    ),
  );
};
