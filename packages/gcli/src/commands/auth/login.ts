import { lastValueFrom, Observable, of } from 'rxjs';
import { catchError, map, switchMap, tap } from 'rxjs/operators';

import { GraphqlClienAPI } from '~/services/gql-client';
import { Logger } from '~/services/log';
import {
  forgetLegacyLogin$,
  openSession$,
  saveSession$,
} from '~/services/session';

import { browserLogin$ } from './browser-login';
import { MAIN_LAMBFORGE_API, resolveUploadUrl } from './login-urls';

export interface LoginOptions {
  url?: string;
  uploadUrl?: string;
  /** an API key: kept as it is */
  ci?: boolean;
  /** the one-time ticket of Profile -> CLI, or with `ci` the API key */
  token?: string;
  /** who takes the ticket; only a copy of the platform has its own */
  issuer?: string;
  /** commander's --no-browser */
  browser?: boolean;
  /** No stdout output (mcp:start: stdout is the MCP channel). */
  silent?: boolean;
}

/** The ticket becomes a sign-in BEFORE anything is written: one that does not
    work leaves the old login as it was. */
export const loginWithToken$ = (
  cmd: LoginOptions & { token: string },
): Observable<unknown> =>
  (cmd.ci
    ? of({ token: cmd.token })
    : openSession$(cmd.token, cmd.issuer)
  ).pipe(
    switchMap((tokens) =>
      saveSession$({
        ...tokens,
        url: cmd.url || MAIN_LAMBFORGE_API,
        uploadUrl: resolveUploadUrl(cmd.uploadUrl, cmd.url),
      }),
    ),
    switchMap(forgetLegacyLogin$),
    // One request with the new token: the sign-in is in Profile -> Active
    // sessions now, not at the first command. Best effort.
    switchMap(() =>
      cmd.ci ? of(null) : GraphqlClienAPI.me().pipe(catchError(() => of(null))),
    ),
    tap((me) => {
      if (cmd.silent) return;
      if (cmd.ci) Logger.log('Logged in with an API key');
      else Logger.log('Logged in', ...(me ? [`as "${me.email}"`] : []));
    }),
    map(() => undefined),
  );

/** No --token: log in through the browser, then continue like a pasted one. */
export default (cmd: LoginOptions) =>
  lastValueFrom(
    (cmd.token || cmd.ci
      ? of({ token: cmd.token ?? '', issuer: cmd.issuer })
      : browserLogin$(cmd.url || MAIN_LAMBFORGE_API, {
          openBrowser: cmd.browser !== false,
        })
    ).pipe(
      tap(({ token }) => {
        if (!token) throw new Error('--ci needs --token with an API key');
      }),
      switchMap((login) => loginWithToken$({ ...cmd, ...login })),
    ),
  );
