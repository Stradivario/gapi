import { lastValueFrom, Observable, of } from 'rxjs';
import { map, switchMap, tap } from 'rxjs/operators';

import { parseProjectId, projectIdForChange } from '~/helpers';
import {
  AgentsApi,
  AgentWebhookDeliveryRow,
  AgentWebhookInput,
  AgentWebhookRow,
} from '~/services/agents-api';
import { ui } from '~/services/ui';

import { agentIdOf, defined, intFlag } from './shared';

/* Agent webhooks (plan 67 F): signed POSTs to your server on agent events. */

export const WEBHOOK_EVENTS = [
  'answer.finished',
  'answer.failed',
  'conversation.started',
  'spend.warning',
  'budget.warning',
  'budget.reached',
  'webhook.test',
];

const checkEvents = (events: string[]) => {
  const bad = events.filter((e) => !WEBHOOK_EVENTS.includes(e));
  if (bad.length) {
    throw new Error(
      `Unknown event ${bad.join(', ')} - use ${WEBHOOK_EVENTS.join(', ')}`,
    );
  }
};

const checkUrl = (url: string) => {
  if (!/^https:\/\/[^/\s]+/i.test(url)) {
    throw new Error('--url must be a public https:// address');
  }
};

/** agent refs (id / name / type) -> ids; no refs = no request. */
const agentIds$ = (
  projectId: string,
  refs?: string[],
): Observable<string[] | undefined> =>
  refs?.length
    ? AgentsApi.list(projectId).pipe(
        map((agents) => refs.map((r) => agentIdOf(agents, r))),
      )
    : of(undefined);

const deliveryRow = (d: AgentWebhookDeliveryRow) => ({
  id: d.id,
  event: d.event ?? '',
  status: d.status ?? '',
  attempts: String(d.attempts ?? 0),
  http: d.lastStatus == null ? '' : String(d.lastStatus),
  error: d.lastError ?? '',
  ms: d.durationMs == null ? '' : String(d.durationMs),
  created: d.createdAt ?? '',
  next: d.status === 'pending' ? (d.nextAttemptAt ?? '') : '',
});

const printSecret = (secret: string, webhook: AgentWebhookRow) => {
  ui.warn(
    'The signing secret is shown only ONCE - store it now (e.g. LAMBFORGE_WEBHOOK_SECRET on your server):',
    'agent-webhook',
  );
  ui.print(secret);
  ui.info(
    `Verify each POST with verifyWebhook({ body, headers, secret }) from @lambforge/agents/node (webhook ${webhook.id})`,
    'agent-webhook',
  );
};

export const listWebhooks = (cmd: { project?: string; json?: boolean }) =>
  lastValueFrom(
    parseProjectId(cmd.project).pipe(
      switchMap((projectId) => AgentsApi.webhooks(projectId)),
      tap((hooks) => {
        if (cmd.json) return ui.print(JSON.stringify(hooks, null, 2));
        if (!hooks.length)
          return ui.info(
            'No webhooks yet - gcli agent:webhook:create --url https://... --event answer.finished',
          );
        ui.table(
          hooks.map((h) => ({
            name: h.name ?? '',
            id: h.id,
            url: h.url ?? '',
            events: (h.events ?? []).join(', '),
            agents: (h.agentIds ?? []).join(', ') || 'all',
            text: h.includeText ? 'yes' : 'no',
            status: h.active
              ? 'active'
              : `off${h.disabledReason ? ` (${h.disabledReason})` : ''}`,
            failures: String(h.failureCount ?? 0),
            last: h.lastDelivery
              ? `${h.lastDelivery.event} ${h.lastDelivery.status} ${h.lastDelivery.lastStatus ?? ''}`.trim()
              : '',
          })),
        );
      }),
    ),
  );

export interface WebhookFlags {
  project?: string;
  url?: string;
  event?: string[];
  agent?: string[];
  includeText?: boolean;
  name?: string;
  active?: boolean;
  json?: boolean;
}

export const createWebhook = (cmd: WebhookFlags) => {
  if (!cmd.url) throw new Error('--url is required (a public https:// URL)');
  checkUrl(cmd.url);
  if (!cmd.event?.length) {
    throw new Error(`Give at least one --event (${WEBHOOK_EVENTS.join(', ')})`);
  }
  checkEvents(cmd.event);
  return lastValueFrom(
    projectIdForChange(cmd.project).pipe(
      switchMap((projectId) =>
        agentIds$(projectId, cmd.agent).pipe(
          switchMap((agentIds) =>
            AgentsApi.createWebhook(
              projectId,
              defined({
                name: cmd.name ?? new URL(cmd.url!).host,
                url: cmd.url,
                events: cmd.event,
                agentIds,
                includeText: cmd.includeText ?? false,
                active: true,
              }) as AgentWebhookInput,
            ),
          ),
        ),
      ),
      tap(({ secret, webhook }) => {
        if (cmd.json)
          return ui.print(JSON.stringify({ secret, webhook }, null, 2));
        ui.success(
          `Webhook "${webhook.name}" created (${webhook.id}) - ${(webhook.events ?? []).join(', ')}`,
          'agent-webhook',
        );
        printSecret(secret, webhook);
        ui.info(
          `Try it: gcli agent:webhook:test ${webhook.id}`,
          'agent-webhook',
        );
      }),
    ),
  );
};

export const updateWebhook = (id: string, cmd: WebhookFlags) => {
  if (cmd.url) checkUrl(cmd.url);
  if (cmd.event?.length) checkEvents(cmd.event);
  const given = [
    cmd.url,
    cmd.event?.length ? cmd.event : undefined,
    cmd.agent?.length ? cmd.agent : undefined,
    cmd.includeText,
    cmd.name,
    cmd.active,
  ].filter((v) => v !== undefined);
  if (!given.length) {
    throw new Error(
      'Nothing to change - give --url, --event, --agent, --include-text/--no-include-text, --name or --active/--no-active',
    );
  }
  return lastValueFrom(
    projectIdForChange(cmd.project).pipe(
      switchMap((projectId) =>
        agentIds$(projectId, cmd.agent).pipe(
          switchMap((agentIds) =>
            AgentsApi.updateWebhook(
              projectId,
              id,
              defined({
                name: cmd.name,
                url: cmd.url,
                events: cmd.event?.length ? cmd.event : undefined,
                agentIds,
                includeText: cmd.includeText,
                active: cmd.active,
              }) as AgentWebhookInput,
            ),
          ),
        ),
      ),
      tap((h) => {
        if (cmd.json) return ui.print(JSON.stringify(h, null, 2));
        ui.success(
          `Webhook "${h.name}" updated - ${h.active ? 'active' : 'off'}, ${(h.events ?? []).join(', ')}`,
          'agent-webhook',
        );
      }),
    ),
  );
};

export const deleteWebhook = (id: string, cmd: { project?: string }) =>
  lastValueFrom(
    projectIdForChange(cmd.project).pipe(
      switchMap((projectId) => AgentsApi.deleteWebhook(projectId, id)),
      tap((ok) =>
        ok
          ? ui.success(`Webhook ${id} deleted`, 'agent-webhook')
          : ui.warn(
              `No webhook ${id} - gcli agent:webhook:list`,
              'agent-webhook',
            ),
      ),
    ),
  );

export const rotateWebhook = (
  id: string,
  cmd: { project?: string; json?: boolean },
) =>
  lastValueFrom(
    projectIdForChange(cmd.project).pipe(
      switchMap((projectId) => AgentsApi.rotateWebhook(projectId, id)),
      tap(({ secret, webhook }) => {
        if (cmd.json)
          return ui.print(JSON.stringify({ secret, webhook }, null, 2));
        ui.success(
          `New signing secret for "${webhook.name}" - the old one stops working now`,
          'agent-webhook',
        );
        printSecret(secret, webhook);
      }),
    ),
  );

export const testWebhook = (
  id: string,
  cmd: { project?: string; json?: boolean },
) =>
  lastValueFrom(
    projectIdForChange(cmd.project).pipe(
      switchMap((projectId) => AgentsApi.testWebhook(projectId, id)),
      tap((d) => {
        if (cmd.json) return ui.print(JSON.stringify(d, null, 2));
        ui.success(
          `Test event queued (delivery ${d.id}, ${d.status}) - see it with gcli agent:webhook:deliveries ${id}`,
          'agent-webhook',
        );
      }),
    ),
  );

export const listDeliveries = (
  webhookId: string | undefined,
  cmd: { project?: string; limit?: string; after?: string; json?: boolean },
) => {
  const limit = intFlag(cmd.limit, '--limit', 1, 100);
  return lastValueFrom(
    parseProjectId(cmd.project).pipe(
      switchMap((projectId) =>
        AgentsApi.webhookDeliveries({
          projectId,
          webhookId: webhookId || undefined,
          limit,
          after: cmd.after,
        }),
      ),
      tap((page) => {
        if (cmd.json) return ui.print(JSON.stringify(page, null, 2));
        ui.table((page?.items ?? []).map(deliveryRow));
        if (page?.nextCursor) ui.info(`More: --after ${page.nextCursor}`);
      }),
    ),
  );
};

export const redeliver = (
  deliveryId: string,
  cmd: { project?: string; json?: boolean },
) =>
  lastValueFrom(
    projectIdForChange(cmd.project).pipe(
      switchMap((projectId) =>
        AgentsApi.redeliverWebhook(projectId, deliveryId),
      ),
      tap((d) => {
        if (cmd.json) return ui.print(JSON.stringify(d, null, 2));
        ui.success(
          `Delivery ${d.id} (${d.event}) sent again - ${d.status}`,
          'agent-webhook',
        );
      }),
    ),
  );
