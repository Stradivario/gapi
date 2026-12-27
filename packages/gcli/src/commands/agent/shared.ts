import { readFile } from 'node:fs/promises';

import { defer, Observable, of } from 'rxjs';
import { map, switchMap } from 'rxjs/operators';

import { AgentsApi, ProjectAgentRow } from '~/services/agents-api';

/** Repeatable flag: `--origin a --origin b` or `--origin a,b`. */
export const collect = (value: string, previous: string[] = []) => [
  ...previous,
  ...value
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean),
];

const isId = (v: string) => /^[a-f0-9]{24}$/i.test(v);

/** An agent of the project by id or name. */
export function findAgent$(
  projectId: string,
  ref: string,
): Observable<ProjectAgentRow> {
  return AgentsApi.list(projectId).pipe(
    map((agents) => {
      const agent = agents.find((a) =>
        isId(ref)
          ? a.id === ref
          : a.name === ref || a.type === ref.toUpperCase(),
      );
      if (!agent) {
        throw new Error(
          `No agent "${ref}" in this project - see gcli agent:list`,
        );
      }
      return agent;
    }),
  );
}

/** The project's MCP-server lambda by id or name. */
export function findMcpLambda$(
  projectId: string,
  ref?: string,
): Observable<string | undefined> {
  if (!ref) return of(undefined);
  return AgentsApi.mcpServers(projectId).pipe(
    map((servers) => {
      const server = servers.find((s) => s.id === ref || s.name === ref);
      if (!server) {
        throw new Error(
          `No MCP server "${ref}" in this project (${servers.map((s) => s.name).join(', ') || 'none - deploy a lambda with mcp: true'})`,
        );
      }
      return server.id;
    }),
  );
}

/** `--instructions` text or `--instructions-file` contents. */
export function instructions$(cmd: {
  instructions?: string;
  instructionsFile?: string;
}): Observable<string | undefined> {
  if (cmd.instructionsFile) {
    return defer(() => readFile(cmd.instructionsFile!, 'utf8'));
  }
  return of(cmd.instructions);
}

/** An agent of the project by id, name or type (case-insensitive). */
export const agentIdOf = (
  agents: { id: string; name?: string; type?: string }[],
  ref: string,
) => {
  const r = ref.trim().toLowerCase();
  const a = agents.find(
    (x) =>
      x.id === ref ||
      (x.name ?? '').toLowerCase() === r ||
      (x.type ?? '').toLowerCase() === r,
  );
  if (!a)
    throw new Error(`No agent "${ref}" in this project - gcli agent:list`);
  return a.id;
};

export const agentRow = (a: ProjectAgentRow) => ({
  name: a.name,
  type: a.type,
  kind: a.kind ?? 'chat',
  id: a.id,
  mcp: a.mcpLambdaName,
  tools: (a.tools ?? []).length,
  model: a.modelName,
  active: a.isActive === false ? 'no' : 'yes',
  published: a.embed?.published ? `yes (${a.embed.identity ?? 'auto'})` : 'no',
  origins: (a.embed?.allowedOrigins ?? []).join(', '),
});

/** Drop undefined so an update changes only what was given. */
export const defined = (o: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

export const withInputs = <T>(
  projectId: string,
  cmd: { instructions?: string; instructionsFile?: string; mcp?: string },
  build: (input: {
    instructions?: string;
    mcpLambdaId?: string;
  }) => Observable<T>,
) =>
  instructions$(cmd).pipe(
    switchMap((instructions) =>
      findMcpLambda$(projectId, cmd.mcp).pipe(
        switchMap((mcpLambdaId) => build({ instructions, mcpLambdaId })),
      ),
    ),
  );

/** An agent of the project by id, name or type (case-insensitive). */
export const agentByRef$ = (projectId: string, ref: string) =>
  AgentsApi.list(projectId).pipe(
    map((agents) => {
      const id = agentIdOf(agents, ref);
      return agents.find((a) => a.id === id)!;
    }),
  );

/** Money in the report's currency (EUR, USD...); a plain number without one. */
export const money = (amount?: number | null, currency?: string | null) => {
  const n = Number(amount ?? 0);
  if (!currency) return n.toFixed(4);
  try {
    return new Intl.NumberFormat('en', {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: Math.abs(n) > 0 && Math.abs(n) < 1 ? 4 : 2,
    }).format(n);
  } catch {
    return `${n.toFixed(4)} ${currency}`;
  }
};

/** 12345 -> "12,345" */
export const count = (n?: number | null) =>
  new Intl.NumberFormat('en').format(Number(n ?? 0));

/** `--tag key=value` -> [key, value]; the key as the server allows it. */
export const parseTag = (tag: string, flag = '--tag'): [string, string] => {
  const i = tag.indexOf('=');
  const key = i > 0 ? tag.slice(0, i).trim() : '';
  const value = i > 0 ? tag.slice(i + 1).trim() : '';
  if (!/^[a-zA-Z][a-zA-Z0-9_]{0,31}$/.test(key) || !value) {
    throw new Error(
      `${flag} is key=value (key: a letter then letters, digits or _, up to 32), e.g. ${flag} school=sofia-12`,
    );
  }
  if (value.length > 64)
    throw new Error(`${flag}: the value is 1-64 characters`);
  return [key, value];
};

/** A whole number flag in a range, or undefined when not given. */
export const intFlag = (
  value: string | undefined,
  flag: string,
  min: number,
  max = Number.MAX_SAFE_INTEGER,
) => {
  if (value === undefined) return undefined;
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) {
    throw new Error(
      `${flag} must be a whole number${max === Number.MAX_SAFE_INTEGER ? ` >= ${min}` : ` from ${min} to ${max}`}`,
    );
  }
  return n;
};
