import { concat, lastValueFrom, Observable, of } from 'rxjs';
import {
  catchError,
  filter,
  map,
  switchMap,
  tap,
  toArray,
} from 'rxjs/operators';

import { ReportedError } from '~/helpers';
import { GraphqlClienAPI } from '~/services/gql-client';
import { errorText, step, ui } from '~/services/ui';

import { browserLogin$ } from '../auth/browser-login';
import { loginWithToken$ } from '../auth/login';
import { MAIN_LAMBFORGE_API } from '../auth/login-urls';
import { ClaudeHome, claudeHome } from './claude-home';
import { connectClaude$ } from './claude-mcp';
import { installGcli$ } from './install-gcli';
import { saveSkill$ } from './skill';

/** commander's `--no-<part>`: false = left out. */
interface SetupOptions {
  gcli?: boolean;
  skill?: boolean;
  mcp?: boolean;
  login?: boolean;
  browser?: boolean;
  claudeDir?: string;
  from?: string;
}

/** Last: it waits for a person, and nothing before it needs an account. */
const signIn$ = (openBrowser: boolean): Observable<string> =>
  GraphqlClienAPI.me().pipe(
    map((me) => `signed in as ${me.email ?? me.name ?? me.id}`),
    catchError(() =>
      browserLogin$(MAIN_LAMBFORGE_API, { openBrowser }).pipe(
        switchMap((login) => loginWithToken$({ ...login, silent: true })),
        map(() => 'signed in'),
      ),
    ),
    tap((text) => ui.success(text, 'sign-in')),
  );

/** One part: what went wrong is said, and the other parts still run. */
const part$ = (name: string, work$: Observable<string>): Observable<string> =>
  work$.pipe(
    map(() => ''),
    catchError((e) => {
      ui.error(errorText(e), name);
      return of(name);
    }),
  );

const working = (label: string, scope: string) =>
  step<string>(label, { scope, done: (text) => text });

/** The way to start Claude Code so that it finds all this. */
const startWith = ({ dir, mustBeNamed }: ClaudeHome): string =>
  !mustBeNamed
    ? 'claude'
    : process.platform === 'win32'
      ? `$env:CLAUDE_CONFIG_DIR="${dir}"; claude`
      : `CLAUDE_CONFIG_DIR="${dir}" claude`;

export default (cmd: SetupOptions) => {
  const home = claudeHome(cmd.claudeDir);
  ui.header('Setting up Lambforge for Claude Code');
  return lastValueFrom(
    concat(
      ...[
        cmd.gcli !== false &&
          part$(
            'gcli',
            installGcli$(cmd.from).pipe(working('checking', 'gcli')),
          ),
        cmd.skill !== false &&
          part$(
            'skill',
            saveSkill$(home).pipe(working('downloading', 'skill')),
          ),
        cmd.mcp !== false &&
          part$(
            'Claude Code',
            connectClaude$(home).pipe(working('connecting', 'Claude Code')),
          ),
        cmd.login !== false && part$('sign-in', signIn$(cmd.browser !== false)),
      ].filter((part) => !!part),
    ).pipe(
      filter(Boolean),
      toArray(),
      tap((failed) => {
        if (failed.length) {
          ui.error(
            `Not finished: ${failed.join(', ')}. Fix it and run the same command again`,
          );
          throw new ReportedError(`setup: ${failed.join(', ')}`);
        }
        ui.done('Lambforge is ready');
        ui.print(
          [
            'Start Claude Code (an open one: close it first):',
            `  ${startWith(home)}`,
            'and ask it for example: Show me my Lambforge projects',
          ].join('\n'),
        );
      }),
    ),
  );
};
