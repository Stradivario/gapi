import { existsSync } from 'node:fs';
import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';

import { concat, defer, lastValueFrom, Observable, of } from 'rxjs';
import { catchError, map, switchMap, tap, toArray } from 'rxjs/operators';

import { projectIdForChange } from '~/helpers';
import { AgentsApi, ProjectAgentRow } from '~/services/agents-api';
import { TokensApi } from '~/services/platform-api';
import { ui } from '~/services/ui';

import { GitignoreMatcher } from '../workspace/gitignore';
import {
  browserSnippet,
  Framework,
  FRAMEWORKS,
  SampleFile,
  sampleFiles,
} from './init-templates';
import { agentIdOf } from './shared';

/*
 * `gcli agent:init` (plan 67 J, plan 68): everything a developer needs to
 * put a project agent on their own site - a project API key for their
 * server (`lfk_`, createToken with agents:session + usage:read, limited to
 * the agent; secret agent keys are retired by plan 68), the .env variables,
 * a session route and a usage route for their framework (@lambforge/sdk),
 * and the browser snippet. Never overwrites: an existing variable is kept,
 * an existing file gets a `.lambforge` sibling instead.
 */

export interface InitFlags {
  project?: string;
  agent?: string;
  framework?: string;
  dir?: string;
  yes?: boolean;
  newKey?: boolean;
}

export const INIT_SCOPES = ['agents:session', 'usage:read'];

/** The .env variable the sample routes read the API key from. */
export const KEY_VAR = 'LAMBFORGE_API_KEY';
/** What agent:init wrote before plan 68 (a secret agent key). */
const OLD_KEY_VAR = 'LAMBFORGE_KEY';

/** API key names are unique per project: the minute keeps a re-run apart. */
export const initKeyName = (agentName: string, now = new Date()) =>
  `${agentName} server (agent:init ${now.toISOString().slice(0, 16).replace('T', ' ')})`;

const readText$ = (path: string) =>
  defer(() => readFile(path, 'utf8')).pipe(catchError(() => of('')));

/** Variable names set in a .env text (`NAME=`, `export NAME=`). */
export const envNames = (text: string) =>
  new Set(
    text
      .split(/\r?\n/)
      .map((l) => /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/.exec(l))
      .filter((m): m is RegExpExecArray => !!m)
      .map((m) => m[1]),
  );

/** The lines to append: only variables the file does not have yet. */
export const envAppend = (current: string, vars: [string, string][]) => {
  const have = envNames(current);
  const added = vars.filter(([k]) => !have.has(k));
  const kept = vars.filter(([k]) => have.has(k)).map(([k]) => k);
  if (!added.length) return { text: '', added: [] as string[], kept };
  const lead = current && !current.endsWith('\n') ? '\n' : '';
  const text = `${lead}${current ? '\n' : ''}# Lambforge agent (gcli agent:init)\n${added
    .map(([k, v]) => `${k}=${v}`)
    .join('\n')}\n`;
  return { text, added: added.map(([k]) => k), kept };
};

/** A path that does not exist yet: `x.ts`, else `x.lambforge.ts`, else null. */
export const freePath = (
  dir: string,
  rel: string,
  exists: (p: string) => boolean = existsSync,
) => {
  if (!exists(join(dir, rel))) return rel;
  const alt = rel.replace(/(\.[a-z]+)$/i, '.lambforge$1');
  return exists(join(dir, alt)) ? null : alt;
};

const pickAgent = (agents: ProjectAgentRow[], ref?: string) => {
  if (ref) {
    const id = agentIdOf(agents, ref);
    return agents.find((a) => a.id === id)!;
  }
  if (agents.length === 1) return agents[0];
  if (!agents.length)
    throw new Error('The project has no agents yet - gcli agent:create --help');
  throw new Error(
    `The project has ${agents.length} agents - pick one with --agent: ${agents
      .map((a) => `${a.name} (${a.type})`)
      .join(', ')}`,
  );
};

/** Make sure .env is git-ignored in the folder (asks, or --yes). */
const ensureIgnored$ = (dir: string, yes: boolean): Observable<boolean> => {
  if (new GitignoreMatcher(dir).ignored('.env')) return of(true);
  return (yes ? of(true) : ui.confirm('Add .env to .gitignore?')).pipe(
    switchMap((ok) => {
      if (!ok) {
        ui.warn(
          '.env is NOT git-ignored - never commit it, it holds a secret key',
          'agent-init',
        );
        return of(false);
      }
      const path = join(dir, '.gitignore');
      return readText$(path).pipe(
        switchMap((text) =>
          defer(() =>
            appendFile(
              path,
              `${text && !text.endsWith('\n') ? '\n' : ''}.env\n`,
            ),
          ),
        ),
        tap(() => ui.success('.env added to .gitignore', 'agent-init')),
        map(() => true),
      );
    }),
  );
};

/** Writes the sample files; returns the paths written (relative). */
const writeSamples$ = (dir: string, files: SampleFile[]) =>
  concat(
    ...files.map((f) =>
      defer(() => {
        const rel = freePath(dir, f.path);
        if (!rel) {
          ui.warn(
            `${f.path} and its .lambforge copy exist - not written`,
            'agent-init',
          );
          return of(null);
        }
        if (rel !== f.path) {
          ui.warn(
            `${f.path} exists - wrote ${rel} instead, merge it yourself`,
            'agent-init',
          );
        }
        const path = join(dir, rel);
        return defer(() => mkdir(dirname(path), { recursive: true })).pipe(
          switchMap(() => defer(() => writeFile(path, f.content, 'utf8'))),
          map(() => rel),
        );
      }),
    ),
  ).pipe(
    toArray(),
    map((paths) => paths.filter((p): p is string => !!p)),
  );

export const init = (cmd: InitFlags) => {
  const framework = (cmd.framework ?? 'node') as Framework;
  if (!FRAMEWORKS.includes(framework)) {
    throw new Error(`--framework is ${FRAMEWORKS.join(' | ')}`);
  }
  const dir = resolve(cmd.dir ?? process.cwd());
  if (!existsSync(dir)) throw new Error(`--dir ${dir} does not exist`);
  const envPath = join(dir, '.env');

  return lastValueFrom(
    projectIdForChange(cmd.project).pipe(
      switchMap((projectId) =>
        AgentsApi.list(projectId).pipe(
          map((agents) => ({ projectId, agent: pickAgent(agents, cmd.agent) })),
        ),
      ),
      // ask about .gitignore before a key exists: a "no" in CI leaves nothing behind
      switchMap((ctx) => ensureIgnored$(dir, !!cmd.yes).pipe(map(() => ctx))),
      switchMap((ctx) =>
        readText$(envPath).pipe(map((env) => ({ ...ctx, env }))),
      ),
      switchMap(({ projectId, agent, env }) => {
        const names = envNames(env);
        const hasKey = names.has(KEY_VAR);
        if (hasKey && !cmd.newKey) {
          ui.info(
            `${KEY_VAR} is already in .env - kept, no new key (--new-key makes one)`,
            'agent-init',
          );
        }
        if (names.has(OLD_KEY_VAR)) {
          ui.warn(
            `.env has ${OLD_KEY_VAR} (an old secret agent key) - the routes now use ${KEY_VAR}; remove it and revoke that key (gcli agent:key:list, agent:key:revoke <id>)`,
            'agent-init',
          );
        }
        const key$: Observable<string | null> =
          hasKey && !cmd.newKey
            ? of(null)
            : TokensApi.create({
                projectId,
                name: initKeyName(agent.name),
                scopes: INIT_SCOPES,
                agents: [agent.id],
              }).pipe(
                tap((created) =>
                  ui.success(
                    `API key "${created.name}" created (${INIT_SCOPES.join(', ')}, only ${agent.name})`,
                    'agent-init',
                  ),
                ),
                map((created) => created.token ?? null),
              );
        return key$.pipe(
          switchMap((key) => {
            const vars: [string, string][] = [
              ...(key ? [[KEY_VAR, key] as [string, string]] : []),
              ['LAMBFORGE_AGENT', agent.id],
            ];
            const change = envAppend(env, vars);
            if (key && change.kept.includes(KEY_VAR)) {
              ui.warn(
                `The new key is shown only ONCE and .env already has ${KEY_VAR} (not overwritten) - put it there yourself:`,
                'agent-init',
              );
              ui.print(key);
            }
            change.kept
              .filter((k) => k !== KEY_VAR)
              .forEach((k) =>
                ui.warn(
                  `${k} is already in .env - kept as it is`,
                  'agent-init',
                ),
              );
            const write$ = change.text
              ? defer(() => appendFile(envPath, change.text, 'utf8')).pipe(
                  tap(() =>
                    ui.success(
                      `.env: added ${change.added.join(', ')}`,
                      'agent-init',
                    ),
                  ),
                )
              : of(null);
            return write$;
          }),
          switchMap(() =>
            writeSamples$(
              dir,
              sampleFiles(framework, {
                typescript: existsSync(join(dir, 'tsconfig.json')),
                srcApp: existsSync(join(dir, 'src', 'app')),
              }),
            ),
          ),
          tap((written) => {
            written.forEach((p) => ui.success(`wrote ${p}`, 'agent-init'));
            ui.header('Next steps');
            ui.print('1. npm i @lambforge/sdk @lambforge/agent-chat rxjs');
            ui.print(
              `2. Fill in currentUserId() in ${written.join(', ') || 'the routes'} - your signed-in user's id (the conversations belong to it)`,
            );
            ui.print(
              framework === 'next'
                ? '3. next dev reads .env by itself'
                : '3. Mount the routes and start with the .env loaded: node --env-file=.env server.mjs',
            );
            ui.print('4. In your page:\n');
            ui.print(browserSnippet(agent.name));
            ui.print('');
            ui.info(
              `The agent must be published for your site: gcli agent:publish "${agent.name}" --origin https://your.site`,
              'agent-init',
            );
          }),
        );
      }),
    ),
  );
};
