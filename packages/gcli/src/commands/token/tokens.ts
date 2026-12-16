import { lastValueFrom, Observable, of } from 'rxjs';
import { map, switchMap, tap } from 'rxjs/operators';

import { parseProjectId, projectIdForChange } from '~/helpers';
import { AgentsApi } from '~/services/agents-api';
import { ApiTokenRow, TokensApi } from '~/services/platform-api';
import { ui } from '~/services/ui';

import { agentIdOf } from '../agent/shared';

/** Agent operations - the ones `--agent` narrows (plan 68 V2, the agent-key ids). */
export const AGENT_SCOPES = [
  'agents:manage',
  'agents:session',
  'skills:manage',
  'knowledge:manage',
  'embeddings:create',
  'usage:read',
  'budgets:manage',
  'webhooks:manage',
];

/** The API key scopes this gcli knows (graphql-server ci-token-scopes.ts). */
export const TOKEN_SCOPES = [
  'lambda:read',
  'lambda:deploy',
  'lambda:create',
  'lambda:delete',
  'environment:read',
  'environment:write',
  'environment:delete',
  'cron:read',
  'cron:write',
  'rabbitmq:read',
  'rabbitmq:write',
  'rabbitmq:delete',
  'mq-trigger:read',
  'mq-trigger:write',
  'domain:read',
  'domain:write',
  'plugin:read',
  'plugin:write',
  'cluster:read',
  'cluster:scale',
  'cluster:create',
  'cluster:delete',
  'cluster:kubeconfig',
  'skill:read',
  'skill:write',
  'knowledge:read',
  'knowledge:write',
  ...AGENT_SCOPES,
  'billing:read',
];

/**
 * `--all-deploy`: what an old CI token could do for a deploy pipeline (read,
 * deploy and create lambdas, create / update environments). Deleting lambdas
 * (`lambda:delete`, sensitive) is left out - add it with --scope.
 */
export const ALL_DEPLOY_SCOPES = [
  'lambda:read',
  'lambda:deploy',
  'lambda:create',
  'environment:read',
  'environment:write',
];

/** Scope groups for the "--scope is required" message. */
const SCOPE_GROUPS: [string, string][] = [
  ['Lambdas', 'lambda:read, lambda:deploy, lambda:create, lambda:delete'],
  ['Environments', 'environment:read, environment:write, environment:delete'],
  ['Schedules / queues', 'cron:*, rabbitmq:*, mq-trigger:*'],
  ['Domains / plugins / clusters', 'domain:*, plugin:*, cluster:*'],
  [
    'Agents',
    'agents:manage, agents:session, skills:manage, knowledge:manage, embeddings:create',
  ],
  ['AI usage', 'usage:read, budgets:manage'],
  ['Webhooks', 'webhooks:manage'],
  ['Billing', 'billing:read'],
];

/**
 * A scope this gcli does not know is only a warning and is still sent: the
 * server validates scopes, and a newer server may know more than an older
 * gcli (as agent:key since 1.8.317).
 */
export const checkTokenScopes = (scopes: string[]) => {
  const unknown = scopes.filter((s) => !TOKEN_SCOPES.includes(s));
  if (unknown.length) {
    ui.warn(
      `Scope ${unknown.join(', ')} is not known to this gcli version - if the server accepts it, fine (gcli token:scopes lists what the server knows); update with npm i -g @gapi/gcli@latest`,
      'token',
    );
  }
};

/** What kind of credential a row is: an lfk_ API key or an older JWT token. */
export const tokenKind = (t: ApiTokenRow) => {
  if (t.kind === 'api') return 'api key (lfk_)';
  return t.legacy ? 'legacy token (fixed rights)' : 'legacy token (scoped)';
};

export const tokenStatus = (t: ApiTokenRow) => {
  if (t.revokedAt) return 'revoked';
  if (t.pausedAt || t.blacklisted) return 'paused';
  return 'active';
};

export const tokenRow = (t: ApiTokenRow) => ({
  name: t.name ?? '',
  id: t.id,
  kind: tokenKind(t),
  key: t.keyPrefix ? `${t.keyPrefix}...` : '',
  scopes: t.legacy ? 'legacy rights' : (t.scopes ?? []).join(', '),
  lambdas: (t.lambdas ?? []).join(', ') || 'all',
  agents: (t.agents ?? []).join(', ') || 'all',
  created: t.createdAt ?? '',
  status: tokenStatus(t),
});

export const listTokens = (cmd: { project?: string; json?: boolean }) =>
  lastValueFrom(
    parseProjectId(cmd.project).pipe(
      switchMap((projectId) => TokensApi.list(projectId)),
      tap((tokens) => {
        if (cmd.json) return ui.print(JSON.stringify(tokens, null, 2));
        if (!tokens.length)
          return ui.info('No API keys yet - gcli token:create --help');
        ui.table(tokens.map(tokenRow));
        const old = tokens.filter((t) => t.kind !== 'api' && !t.revokedAt);
        if (old.length) {
          ui.info(
            `${old.length} legacy JWT token(s) still active - they stop working soon; create an lfk_ API key (gcli token:create) and revoke them (gcli token:revoke <id>)`,
            'token',
          );
        }
      }),
    ),
  );

const isId = (v: string) => /^[a-f0-9]{24}$/i.test(v);

/** --agent refs (id, name or type) -> agent ids; ids alone need no request. */
const agentIds$ = (
  projectId: string,
  refs: string[],
): Observable<string[] | undefined> => {
  if (!refs.length) return of(undefined);
  if (refs.every(isId)) return of(refs);
  return AgentsApi.list(projectId).pipe(
    map((agents) => [...new Set(refs.map((r) => agentIdOf(agents, r)))]),
  );
};

export interface CreateTokenFlags {
  project?: string;
  scope?: string[];
  lambda?: string[];
  agent?: string[];
  allDeploy?: boolean;
  json?: boolean;
}

/** --scope values (+ the --all-deploy preset); none is an error - every key has scopes. */
export const tokenScopes = (cmd: { scope?: string[]; allDeploy?: boolean }) => {
  const scopes = [
    ...new Set([
      ...(cmd.allDeploy ? ALL_DEPLOY_SCOPES : []),
      ...(cmd.scope ?? []),
    ]),
  ];
  if (!scopes.length) {
    throw new Error(
      [
        'token:create needs --scope (repeat it) or --all-deploy - an API key only gets the permissions you give it:',
        ...SCOPE_GROUPS.map(([g, ids]) => `  ${g}: ${ids}`),
        'e.g. --scope billing:read, or --all-deploy for a deploy pipeline (gcli token:scopes lists every permission)',
      ].join('\n'),
    );
  }
  return scopes;
};

/**
 * `gcli token:create <name> --scope ...` - a project API key (plan 68 V1):
 * an `lfk_` key with the scopes, optionally limited to some lambdas and
 * agents. The key is printed once.
 */
export const createToken = (name: string, cmd: CreateTokenFlags) => {
  const scopes = tokenScopes(cmd);
  checkTokenScopes(scopes);
  if (cmd.agent?.length && !scopes.some((s) => AGENT_SCOPES.includes(s))) {
    ui.warn(
      `--agent limits only agent operations (${AGENT_SCOPES.join(', ')}) - none of them is among the scopes`,
      'token',
    );
  }
  return lastValueFrom(
    projectIdForChange(cmd.project).pipe(
      switchMap((projectId) =>
        agentIds$(projectId, cmd.agent ?? []).pipe(
          switchMap((agents) =>
            TokensApi.create({
              projectId,
              name,
              scopes,
              lambdas: cmd.lambda,
              agents,
            }),
          ),
        ),
      ),
      tap((created) => {
        if (cmd.json) return ui.print(JSON.stringify(created, null, 2));
        ui.success(
          `API key "${created.name}" created (${created.id})`,
          'token',
        );
        ui.warn('Copy it now - it is shown only once:', 'token');
        ui.print(created.token ?? '');
        if (!String(created.token ?? '').startsWith('lfk_')) {
          ui.warn(
            'This server issued an old JWT token, not an lfk_ API key (the server is not updated yet) - replace it once it is',
            'token',
          );
        }
        ui.info(
          'Keep it in your CI secrets or on your server (LAMBFORGE_API_KEY) - never in a browser or a repository. gcli login --ci --token <key> uses it.',
          'token',
        );
      }),
    ),
  );
};

export interface UpdateTokenFlags {
  project?: string;
  name?: string;
  scope?: string[];
  addScope?: string[];
  removeScope?: string[];
  lambda?: string[];
  allLambdas?: boolean;
  agent?: string[];
  allAgents?: boolean;
  json?: boolean;
}

/** The new scope list: --scope replaces, --add-scope / --remove-scope edit the current one. */
export const updatedScopes = (current: string[], cmd: UpdateTokenFlags) => {
  if (cmd.scope?.length && (cmd.addScope?.length || cmd.removeScope?.length)) {
    throw new Error(
      'token:update: use --scope (the full new list) or --add-scope / --remove-scope, not both',
    );
  }
  if (cmd.scope?.length) return [...new Set(cmd.scope)];
  if (!cmd.addScope?.length && !cmd.removeScope?.length) return undefined;
  const removed = new Set(cmd.removeScope ?? []);
  return [
    ...new Set(
      [...current, ...(cmd.addScope ?? [])].filter((s) => !removed.has(s)),
    ),
  ];
};

/**
 * `gcli token:update <id>` (plan 68): change an API key's name and rights in
 * place - the key itself stays the same, so nothing changes where it is used;
 * the next call already has the new rights. Only lfk_ API keys.
 */
export const updateToken = (id: string, cmd: UpdateTokenFlags) => {
  if (cmd.lambda?.length && cmd.allLambdas) {
    throw new Error('token:update: --lambda or --all-lambdas, not both');
  }
  if (cmd.agent?.length && cmd.allAgents) {
    throw new Error('token:update: --agent or --all-agents, not both');
  }
  const lambdas = cmd.allLambdas ? [] : cmd.lambda;
  return lastValueFrom(
    projectIdForChange(cmd.project).pipe(
      switchMap((projectId) =>
        TokensApi.list(projectId).pipe(
          map((tokens) => {
            const token = tokens.find((t) => t.id === id || t.name === id);
            if (!token) {
              throw new Error(
                `token:update: no API key "${id}" in this project (gcli token:list)`,
              );
            }
            const scopes = updatedScopes(token.scopes ?? [], cmd);
            if (scopes) checkTokenScopes(scopes);
            if (
              !cmd.name &&
              !scopes &&
              !lambdas &&
              !cmd.agent?.length &&
              !cmd.allAgents
            ) {
              throw new Error(
                'token:update: nothing to change - give --name, --scope, --add-scope, --remove-scope, --lambda / --all-lambdas or --agent / --all-agents',
              );
            }
            return { projectId, token, scopes };
          }),
          switchMap(({ projectId, token, scopes }) =>
            (cmd.allAgents
              ? of([] as string[])
              : agentIds$(projectId, cmd.agent ?? [])
            ).pipe(
              switchMap((agents) =>
                TokensApi.update({
                  projectId,
                  id: token.id,
                  ...(cmd.name ? { name: cmd.name } : {}),
                  ...(scopes ? { scopes } : {}),
                  ...(lambdas ? { lambdas } : {}),
                  ...(agents ? { agents } : {}),
                }),
              ),
            ),
          ),
        ),
      ),
      tap((t) => {
        if (cmd.json) return ui.print(JSON.stringify(t, null, 2));
        ui.success(
          `"${t.name}" updated - same key, the next call has the new permissions`,
          'token',
        );
        ui.table([tokenRow(t)]);
      }),
    ),
  );
};

export const revokeToken = (id: string, cmd: { project?: string }) =>
  lastValueFrom(
    projectIdForChange(cmd.project).pipe(
      switchMap((projectId) => TokensApi.revoke(projectId, id)),
      tap((t) =>
        ui.success(
          `"${t.name}" revoked - every call with it is refused from now on (final; create a new key to replace it)`,
          'token',
        ),
      ),
    ),
  );

export const listScopes = (cmd: { json?: boolean }) =>
  lastValueFrom(
    TokensApi.scopes().pipe(
      tap((scopes) => {
        if (cmd.json) return ui.print(JSON.stringify(scopes, null, 2));
        ui.table(
          scopes.map((s) => ({
            scope: s.id,
            group: s.group ?? '',
            what: s.label ?? '',
            commands: (s.cli ?? []).join(', '),
            sensitive: s.sensitive ? 'yes' : '',
          })),
        );
      }),
    ),
  );
