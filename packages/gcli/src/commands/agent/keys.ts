import { lastValueFrom } from 'rxjs';
import { switchMap, tap } from 'rxjs/operators';

import { parseProjectId } from '~/helpers';
import { AgentsApi } from '~/services/agents-api';
import { ui } from '~/services/ui';

const SCOPES = ['agents:manage', 'agents:session'];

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
  const bad = (cmd.scope ?? []).filter((s) => !SCOPES.includes(s));
  if (bad.length)
    throw new Error(
      `Unknown scope ${bad.join(', ')} - use ${SCOPES.join(' / ')}`,
    );
  if (kind === 'secret' && !(cmd.scope ?? []).length) {
    throw new Error(`A secret key needs --scope (${SCOPES.join(' and/or ')})`);
  }
  if (kind === 'publishable' && !(cmd.origin ?? []).length) {
    throw new Error(
      'A publishable key needs --origin https://your.site (where browsers use it)',
    );
  }
  return lastValueFrom(
    parseProjectId(cmd.project).pipe(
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
            'Keep it on your server only (LAMBFORGE_KEY) - never in a browser or a repository.',
            'agent-key',
          );
        }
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
