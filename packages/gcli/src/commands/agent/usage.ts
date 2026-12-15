import { lastValueFrom, Observable, of } from 'rxjs';
import { map, switchMap, tap } from 'rxjs/operators';

import { parseProjectId } from '~/helpers';
import {
  AgentConversationUsageRow,
  AgentsApi,
  AgentUsageQuery,
  AgentUsageReport,
  AgentUsageTotalsRow,
} from '~/services/agents-api';
import { ui } from '~/services/ui';

import { agentByRef$, count, intFlag, money, parseTag } from './shared';

export interface UsageFlags {
  project?: string;
  agent?: string;
  subject?: string;
  tag?: string;
  days?: string;
  from?: string;
  to?: string;
  by?: string;
  limit?: string;
  fillDays?: boolean;
  csv?: boolean;
  json?: boolean;
}

const BY =
  /^(day|model|agent|subject|conversation|tag:[a-zA-Z][a-zA-Z0-9_]{0,31})$/;

const checkDate = (value: string | undefined, flag: string) => {
  if (value !== undefined && Number.isNaN(Date.parse(value))) {
    throw new Error(`${flag} is a date, e.g. ${flag} 2026-12-01`);
  }
  return value;
};

/** Flags -> the query (sync: a bad flag throws before any request). */
export const usageQuery = (cmd: UsageFlags) => {
  const by = cmd.by ?? 'model';
  if (!BY.test(by)) {
    throw new Error(
      '--by is day | model | agent | subject | conversation | tag:<key>',
    );
  }
  if (cmd.csv && cmd.json) throw new Error('--csv or --json, not both');
  if (cmd.days !== undefined && (cmd.from || cmd.to)) {
    throw new Error('--days or --from/--to, not both');
  }
  const days = intFlag(cmd.days, '--days', 1, 400);
  const limit = intFlag(cmd.limit, '--limit', 1, 100);
  const tag = cmd.tag ? parseTag(cmd.tag).join('=') : undefined;
  const query: Omit<AgentUsageQuery, 'projectId' | 'agentId'> = {
    subject: cmd.subject || undefined,
    tag,
    days,
    from: checkDate(cmd.from, '--from'),
    to: checkDate(cmd.to, '--to'),
    groupByTag: by.startsWith('tag:') ? by.slice(4) : undefined,
    fillDays: cmd.fillDays ? true : undefined,
  };
  return { by, limit, query };
};

const totalsCells = (t: AgentUsageTotalsRow, currency?: string | null) => ({
  conversations: count(t.conversations),
  answers: count(t.requests),
  tokens: count(t.totalTokens),
  cached: count(t.cachedTokens),
  cost: money(t.costAmount, currency),
});

/** One table row per group of the --by choice. */
export const usageRows = (
  report: AgentUsageReport,
  by: string,
  conversations: AgentConversationUsageRow[] = [],
): Record<string, string>[] => {
  const c = report.currency;
  switch (by) {
    case 'day':
      return (report.days ?? []).map((d) => ({
        day: d.date,
        ...totalsCells(d, c),
      }));
    case 'agent':
      return (report.agents ?? []).map((a) => ({
        agent: a.name ?? a.agentId,
        model: a.modelName ?? '',
        id: a.agentId,
        ...totalsCells(a, c),
      }));
    case 'subject':
      return (report.subjects ?? []).map((s) => ({
        subject: s.subject,
        ...totalsCells(s, c),
      }));
    case 'conversation':
      return conversations.map((v) => ({
        conversation: v.id,
        subject: v.subject ?? '',
        title: v.title ?? '',
        models: (v.models ?? []).join(', '),
        messages: count(v.messageCount),
        answers: count(v.usage?.requests),
        tokens: count(v.usage?.totalTokens),
        cost: money(v.usage?.costAmount, c),
        'last message': v.lastMessageAt ?? '',
      }));
    case 'model':
      return (report.models ?? []).map((m) => ({
        model: m.modelName,
        ...totalsCells(m, c),
      }));
    default:
      return (report.tags ?? []).map((t) => ({
        [t.key ?? by.slice(4)]: t.value,
        ...totalsCells(t, c),
      }));
  }
};

const printSummary = (report: AgentUsageReport, filters: string[]) => {
  const t = report.totals ?? {};
  const c = report.currency;
  const list =
    t.listCostAmount != null && t.listCostAmount !== t.costAmount
      ? ` (list price ${money(t.listCostAmount, c)})`
      : '';
  ui.summary([
    ['Period', `${report.from ?? '?'} - ${report.to ?? '?'} (UTC)`],
    ['Filters', filters.join(', ') || null],
    ['Cost', `${money(t.costAmount, c)}${list}`],
    ['Conversations', count(t.conversations)],
    ['Answers', count(t.requests)],
    [
      'Tokens',
      `${count(t.totalTokens)} (prompt ${count(t.promptTokens)}, completion ${count(t.completionTokens)}, cached ${count(t.cachedTokens)})`,
    ],
  ]);
};

/**
 * `gcli agent:usage` - what the agents cost: a summary and a table by day,
 * model, agent, visitor, conversation or a session tag (plan 67 D);
 * `--csv` prints the server's CSV as is (for piping), `--json` the report.
 */
export const usage = (cmd: UsageFlags) => {
  const { by, limit, query } = usageQuery(cmd);
  return lastValueFrom(
    parseProjectId(cmd.project).pipe(
      switchMap((projectId) =>
        (cmd.agent
          ? agentByRef$(projectId, cmd.agent).pipe(map((a) => a.id))
          : of(undefined)
        ).pipe(map((agentId) => ({ ...query, projectId, agentId }))),
      ),
      switchMap((q): Observable<unknown> => {
        if (cmd.csv) {
          return AgentsApi.usageCsv({ ...q, groupBy: by }).pipe(
            tap((csv) => ui.print(String(csv ?? '').replace(/\n$/, ''))),
          );
        }
        return AgentsApi.usage(q).pipe(
          switchMap((report) =>
            by === 'conversation'
              ? AgentsApi.conversationUsage({
                  projectId: q.projectId,
                  agentId: q.agentId,
                  subject: q.subject,
                  tag: q.tag,
                  from: report?.from ?? q.from,
                  to: report?.to ?? q.to,
                  limit,
                }).pipe(map((page) => ({ report, page })))
              : of({ report, page: null }),
          ),
          tap(({ report, page }) => {
            if (cmd.json) {
              return ui.print(
                JSON.stringify(
                  page ? { ...report, conversations: page } : report,
                  null,
                  2,
                ),
              );
            }
            const filters = [
              cmd.agent && `agent ${cmd.agent}`,
              q.subject && `subject ${q.subject}`,
              q.tag && `tag ${q.tag}`,
            ].filter(Boolean) as string[];
            printSummary(report ?? {}, filters);
            ui.print('');
            ui.table(usageRows(report ?? {}, by, page?.items ?? []));
            if (page?.nextCursor) {
              ui.info(
                `Newest ${page.items.length} conversations shown - --limit (up to 100) for more, or --csv --by conversation for all`,
              );
            }
          }),
        );
      }),
    ),
  );
};
