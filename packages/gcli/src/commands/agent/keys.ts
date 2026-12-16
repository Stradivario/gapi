import { lastValueFrom } from 'rxjs';
import { forkJoin, of } from 'rxjs';
import { map, switchMap, tap } from 'rxjs/operators';

import { parseProjectId, projectIdForChange } from '~/helpers';
import { AgentsApi } from '~/services/agents-api';
import { ui } from '~/services/ui';

import { agentIdOf } from './shared';

export const SCOPES = [
  'agents:session',
  'agents:manage',
  'skills:manage',
  'knowledge:manage',
  'embeddings:create',
  'usage:read',
  'budgets:manage',
  'webhooks:manage',
];

/** Secret agent keys are retired by plan 68: servers use a project API key. */
export const SECRET_KEY_NOTE =
  'For servers use gcli token:create (an API key, lfk_, same scopes and --agent) - secret agent keys work only until they are retired';

/**
 * A scope this gcli does not know is only a warning and is still sent: the
 * server checks scopes, and a newer server may know more than an older gcli
 * (Mathira 2026-12-15: an older gcli refused usage:read).
 */
const checkScopes = (scopes: string[]) => {
  const unknown = scopes.filter((s) => !SCOPES.includes(s));
  if (unknown.length)
    ui.warn(
      `Scope ${unknown.join(', ')} is not known to this gcli version (it knows ${SCOPES.join(', ')}) - if the server accepts it, fine; update with npm i -g @gapi/gcli@latest`,
      'agent-key',
    );
};

export const listKeys = (cmd: { project?: string; json?: boolean }) =>
  lastValueFrom(
    parseProjectId(cmd.project).pipe(
      switchMap((projectId) => AgentsApi.keys(projectId)),
      tap((keys) => {
        if (cmd.json) return ui.print(JSON.stringify(keys, null, 2));
        if (!keys.length)
          return ui.info('No agent keys yet - gcli agent:key:create --help');
        ui.table(
          keys.map((k) => ({
            name: k.name,
            id: k.id,
            kind: k.kind,
            key: `${k.keyPrefix ?? ''}...`,
            scopes: (k.scopes ?? []).join(', '),
            agents: (k.agents ?? []).join(', ') || 'all',
            origins: (k.allowedOrigins ?? []).join(', '),
            'last used': k.lastUsedAt,
            status: k.revokedAt ? 'revoked' : 'active',
          })),
        );
      }),
    ),
  );

export const createKey = (cmd: {
  project?: string;
  name: string;
  kind?: string;
  scope?: string[];
  agent?: string[];
  origin?: string[];
  expires?: string;
  json?: boolean;
}) => {
  const kind = cmd.kind ?? 'secret';
  if (!['secret', 'publishable'].includes(kind)) {
    throw new Error(
      '--kind is secret (server, lfk_) or publishable (browser, lfp_)',
    );
  }
  checkScopes(cmd.scope ?? []);
  if (kind === 'secret' && !(cmd.scope ?? []).length) {
    throw new Error(`A secret key needs --scope (${SCOPES.join(' and/or ')})`);
  }
  if (kind === 'publishable' && !(cmd.origin ?? []).length) {
    throw new Error(
      'A publishable key needs --origin https://your.site (where browsers use it)',
    );
  }
  return lastValueFrom(
    projectIdForChange(cmd.project).pipe(
      switchMap((projectId) =>
        AgentsApi.createKey({
          projectId,
          name: cmd.name,
          kind,
          scopes: cmd.scope,
          agents: cmd.agent,
          allowedOrigins: cmd.origin,
          expiresAt: cmd.expires,
        }),
      ),
      tap(({ key, agentKey }) => {
        if (cmd.json)
          return ui.print(JSON.stringify({ key, agentKey }, null, 2));
        ui.success(
          `Agent key "${agentKey.name}" created (${agentKey.id})`,
          'agent-key',
        );
        ui.warn('Copy it now - it is shown only once:', 'agent-key');
        ui.print(key);
        if (kind === 'secret') {
          ui.info(
            'Keep it on your server only - never in a browser or a repository.',
            'agent-key',
          );
          ui.info(SECRET_KEY_NOTE, 'agent-key');
        }
      }),
    ),
  );
};

/**
 * Change what an existing key may do (and/or its name). The key string stays
 * the same - the server using it keeps its secret. --scope replaces the
 * list; --add-scope / --remove-scope change the current one.
 */
export const updateKey = (
  id: string,
  cmd: {
    project?: string;
    name?: string;
    scope?: string[];
    addScope?: string[];
    removeScope?: string[];
    /** the full new agent list (id / name / type) */
    agent?: string[];
    addAgent?: string[];
    removeAgent?: string[];
    /** every published agent of the project */
    allAgents?: boolean;
    json?: boolean;
  },
) => {
  const changes = [cmd.scope, cmd.addScope, cmd.removeScope].filter(
    (s) => s?.length,
  );
  const agentChanges =
    !!cmd.allAgents ||
    [cmd.agent, cmd.addAgent, cmd.removeAgent].some((s) => s?.length);
  if (!changes.length && !agentChanges && !cmd.name) {
    throw new Error(
      'Nothing to change - give --scope, --add-scope, --remove-scope, --agent, --add-agent, --remove-agent, --all-agents or --name',
    );
  }
  if (cmd.allAgents && [cmd.agent, cmd.addAgent].some((s) => s?.length)) {
    throw new Error('--all-agents cannot go with --agent / --add-agent');
  }
  checkScopes([
    ...(cmd.scope ?? []),
    ...(cmd.addScope ?? []),
    ...(cmd.removeScope ?? []),
  ]);
  const needsKey =
    (!cmd.scope?.length &&
      !!(cmd.addScope?.length || cmd.removeScope?.length)) ||
    (!cmd.agent?.length &&
      !cmd.allAgents &&
      !!(cmd.addAgent?.length || cmd.removeAgent?.length));
  const needsAgents = agentChanges && !cmd.allAgents;
  const project$ = projectIdForChange(cmd.project);
  const key$ = needsKey
    ? project$.pipe(
        switchMap((projectId) => AgentsApi.keys(projectId)),
        map((keys) => {
          const key = keys.find((k) => k.id === id);
          if (!key)
            throw new Error(
              `No agent key ${id} in this project - gcli agent:key:list`,
            );
          return key;
        }),
      )
    : of(null);
  const agents$ = needsAgents
    ? project$.pipe(switchMap((projectId) => AgentsApi.list(projectId)))
    : of([]);
  return lastValueFrom(
    forkJoin([key$, agents$]).pipe(
      map(([key, agents]) => {
        const scopes = changes.length
          ? [
              ...new Set([
                ...(cmd.scope?.length
                  ? cmd.scope
                  : (key?.scopes ?? []).filter((s): s is string => !!s)),
                ...(cmd.addScope ?? []),
              ]),
            ].filter((s) => !(cmd.removeScope ?? []).includes(s))
          : undefined;
        let agentIds: string[] | undefined;
        if (cmd.allAgents) agentIds = [];
        else if (agentChanges) {
          const ids = (refs?: string[]) =>
            (refs ?? []).map((r) => agentIdOf(agents, r));
          const base = cmd.agent?.length
            ? ids(cmd.agent)
            : ((key?.agents ?? []) as string[]).filter(Boolean);
          if (!cmd.agent?.length && !base.length && cmd.removeAgent?.length) {
            throw new Error(
              'The key may use every published agent - list the ones it keeps with --agent',
            );
          }
          const remove = ids(cmd.removeAgent);
          agentIds = [...new Set([...base, ...ids(cmd.addAgent)])].filter(
            (a) => !remove.includes(a),
          );
          if (!agentIds.length) {
            throw new Error(
              'That leaves no agent - use --all-agents for every published agent, or agent:key:revoke',
            );
          }
        }
        return { scopes, agentIds, agents };
      }),
      switchMap(({ scopes, agentIds, agents }) =>
        AgentsApi.updateKey(id, {
          name: cmd.name,
          scopes,
          agents: agentIds,
        }).pipe(map((k) => ({ k, agents }))),
      ),
      tap(({ k, agents }) => {
        if (cmd.json) return ui.print(JSON.stringify(k, null, 2));
        const names = ((k.agents ?? []) as string[]).map(
          (a) => agents.find((x) => x.id === a)?.name ?? a,
        );
        ui.success(
          `Agent key "${k.name}" updated - scopes: ${(k.scopes ?? []).join(', ')}; agents: ${names.length ? names.join(', ') : 'every published agent'} (the key itself is unchanged)`,
          'agent-key',
        );
      }),
    ),
  );
};

export const revokeKey = (id: string, cmd: { revokeSessions?: boolean }) =>
  lastValueFrom(
    AgentsApi.revokeKey(id, cmd.revokeSessions === true).pipe(
      tap((k) =>
        ui.success(
          `Agent key "${k.name}" revoked${cmd.revokeSessions ? ' and its sessions ended' : ' (open sessions run until they expire)'}`,
          'agent-key',
        ),
      ),
    ),
  );
