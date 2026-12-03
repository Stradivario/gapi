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

export const agentRow = (a: ProjectAgentRow) => ({
  name: a.name,
  type: a.type,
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
