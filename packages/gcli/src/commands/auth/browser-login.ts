import { spawn } from 'child_process';
import { hostname, platform } from 'os';
import {
  defer,
  EMPTY,
  filter,
  map,
  Observable,
  of,
  switchMap,
  take,
  takeWhile,
  tap,
  throwIfEmpty,
  timer,
} from 'rxjs';
import { catchError, exhaustMap } from 'rxjs/operators';

import { Logger } from '~/services/log';

/*
 * `gcli login` without --token (feature cli-browser-login): ask the API for a
 * one-time login, print the link + code, open the browser, and wait until
 * the user approves it on lambforge.com. The server makes a one-time ticket;
 * this side only holds a random session id, receives the ticket once and
 * exchanges it at `issuer` (services/session.ts).
 */

export interface BrowserLoginResult {
  /** the ticket */
  token: string;
  issuer: string;
}

export interface StartResponse {
  sessionId: string;
  userCode: string;
  verificationUrl: string;
  expiresAt?: string | null;
  pollIntervalSeconds?: number | null;
}

interface PollResponse {
  status: 'pending' | 'approved' | 'denied' | 'expired';
  ticket?: string | null;
  issuer?: string | null;
}

/** Unauthenticated call to the gateway (the CLI has no token yet). */
const anonymous$ = <T>(
  url: string,
  query: string,
  variables: Record<string, unknown>,
): Observable<T> =>
  defer(() =>
    fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ query, variables }),
    }),
  ).pipe(
    switchMap((res) =>
      defer(
        () =>
          res.json() as Promise<{
            data?: T;
            errors?: { message: string }[];
          }>,
      ).pipe(
        catchError(() => of(null)),
        map((body) => {
          if (body?.errors?.length) {
            throw new Error(body.errors.map((e) => e.message).join('; '));
          }
          if (!body?.data) {
            throw new Error(`${url} answered ${res.status} without data`);
          }
          return body.data;
        }),
      ),
    ),
  );

export const startBrowserLogin$ = (url: string): Observable<StartResponse> =>
  anonymous$<{ startCliLogin: StartResponse }>(
    url,
    `mutation startCliLogin($hostname: String, $platform: String, $apiUrl: String) {
      startCliLogin(hostname: $hostname, platform: $platform, apiUrl: $apiUrl) {
        sessionId userCode verificationUrl expiresAt pollIntervalSeconds
      }
    }`,
    { hostname: hostname(), platform: platform(), apiUrl: url },
  ).pipe(map((d) => d.startCliLogin));

const poll$ = (url: string, sessionId: string): Observable<PollResponse> =>
  anonymous$<{ pollCliLogin: PollResponse }>(
    url,
    `mutation pollCliLogin($sessionId: String!) {
      pollCliLogin(sessionId: $sessionId) { status ticket issuer }
    }`,
    { sessionId },
  ).pipe(map((d) => d.pollCliLogin));

/** Best-effort: the link is printed anyway, so a headless box still works. */
export const openInBrowser = (link: string): void => {
  const [cmd, args] =
    process.platform === 'darwin'
      ? ['open', [link]]
      : process.platform === 'win32'
        ? ['cmd', ['/c', 'start', '""', link]]
        : ['xdg-open', [link]];
  try {
    const child = spawn(cmd, args, { stdio: 'ignore', detached: true });
    child.on('error', () => undefined);
    child.unref();
  } catch {
    /* no browser here - the printed link is enough */
  }
};

const EXPIRED = 'The login link expired. Run `gcli login` again.';

/** Poll until the user approves (or denies, or the link expires). */
export const waitForApproval$ = (
  url: string,
  start: StartResponse,
  pollMs?: number,
): Observable<BrowserLoginResult> => {
  const every = pollMs ?? Math.max(1, start.pollIntervalSeconds ?? 2) * 1000;
  const deadline = start.expiresAt
    ? new Date(start.expiresAt).getTime()
    : Date.now() + 10 * 60_000;
  return timer(every, every).pipe(
    takeWhile(() => Date.now() < deadline + every),
    // a network blip must not end the login
    exhaustMap(() => poll$(url, start.sessionId).pipe(catchError(() => EMPTY))),
    tap(({ status }) => {
      if (status === 'denied') {
        throw new Error('The login was denied in the browser.');
      }
      if (status === 'expired') throw new Error(EXPIRED);
    }),
    filter((p) => p.status === 'approved' && !!p.ticket && !!p.issuer),
    map((p) => ({ token: p.ticket as string, issuer: p.issuer as string })),
    take(1),
    throwIfEmpty(() => new Error(EXPIRED)),
  );
};

export const browserLogin$ = (
  url: string,
  options: {
    openBrowser?: boolean;
    print?: (line: string) => void;
    pollMs?: number;
  } = {},
): Observable<BrowserLoginResult> => {
  const print = options.print ?? ((line: string) => Logger.log(line));
  return startBrowserLogin$(url).pipe(
    tap((start) => {
      print('');
      print('Log in to Lambforge from your browser:');
      print(`  ${start.verificationUrl}`);
      print(`  Code: ${start.userCode}  (check it matches the page)`);
      print('');
      if (options.openBrowser !== false) openInBrowser(start.verificationUrl);
      print('Waiting for approval... (Ctrl+C to cancel)');
    }),
    switchMap((start) => waitForApproval$(url, start, options.pollMs)),
  );
};
