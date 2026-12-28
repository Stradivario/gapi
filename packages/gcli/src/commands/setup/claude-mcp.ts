import { readFile } from 'fs/promises';
import { defer, Observable, of } from 'rxjs';
import { catchError, map, switchMap } from 'rxjs/operators';

import { ClaudeHome } from './claude-home';
import { run$ } from './shell';

const NAME = 'lambforge';
const WINDOWS = process.platform === 'win32';
/** On Windows gcli is a .cmd file, and Claude Code starts programs only. */
const SERVER = WINDOWS
  ? { command: 'cmd', args: ['/c', 'gcli', 'mcp:start'] }
  : { command: 'gcli', args: ['mcp:start'] };

interface McpServer {
  command?: string;
  args?: string[];
}

const NO_CLAUDE = [
  'Claude Code is not installed: https://claude.com/claude-code',
  'Install it and run this again. Another agent? Put this in its MCP settings:',
  JSON.stringify({ mcpServers: { [NAME]: SERVER } }),
].join('\n');

/** What Claude Code has under our name for this person. */
const connected$ = (home: ClaudeHome): Observable<McpServer | null> =>
  defer(() => readFile(home.settings, 'utf-8')).pipe(
    map(
      (text) =>
        (JSON.parse(text) as { mcpServers?: Record<string, McpServer> })
          .mcpServers?.[NAME] ?? null,
    ),
    catchError(() => of(null)),
  );

/** One that cannot start here: `gcli` alone on Windows (older instructions). */
const cannotStart = (server: McpServer): boolean =>
  WINDOWS && server.command === 'gcli';

const claude$ = (home: ClaudeHome, args: string): Observable<string> =>
  run$(`claude ${args}`, home.env).pipe(
    map(({ code, output }) => {
      if (code) throw new Error(output);
      return output;
    }),
  );

const add$ = (home: ClaudeHome): Observable<string> =>
  claude$(
    home,
    `mcp add --scope user ${NAME} -- ${[SERVER.command, ...SERVER.args].join(' ')}`,
  ).pipe(map(() => 'connected'));

/** The platform's tools in Claude Code. A connection of the person's own under
    this name stays as it is. */
export const connectClaude$ = (home: ClaudeHome): Observable<string> =>
  run$('claude --version').pipe(
    switchMap(({ code }) => {
      if (code) throw new Error(NO_CLAUDE);
      return connected$(home);
    }),
    switchMap((server) => {
      if (!server) return add$(home);
      return cannotStart(server)
        ? claude$(home, `mcp remove --scope user ${NAME}`).pipe(
            switchMap(() => add$(home)),
          )
        : of('already connected');
    }),
  );
