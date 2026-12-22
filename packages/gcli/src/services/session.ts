import { chmod, mkdir, readFile, rename, rm, writeFile } from 'fs/promises';
import { defer, forkJoin, Observable, of, throwError, timer } from 'rxjs';
import { catchError, map, retry, switchMap } from 'rxjs/operators';

import { legacyLoginFiles, mainDirectory, sessionFile } from '~/types';

/*
 * The sign-in of this machine (feature cli-browser-login): what
 * auth.lambforge.com answers for a one-time ticket, kept in ONE file that only
 * its owner can read. The access token lives 15 minutes and is renewed here;
 * every renewal gives a new refresh token and the old one stops, so the file is
 * read again each time and replaced in one step (another gcli may be running).
 * The API address is in it too: a token and its server change together.
 * A `--ci` login is an API key: a token alone, never renewed.
 */
export interface Session {
  token: string;
  refresh?: string;
  /** ms since 1970 */
  expiresAt?: number;
  issuer?: string;
  /** The API this sign-in is for: kept with the token, so that a token never
      goes to the server of another login. */
  url: string;
  uploadUrl?: string;
}

/** What the sign-in page answers; where it is used is the login's. */
type Tokens = Omit<Session, 'url' | 'uploadUrl'>;

export const MAIN_ISSUER = 'https://auth.lambforge.com';
const CLIENT_ID = 'lambforge';
const TICKET_GRANT = 'urn:lambforge:params:oauth:grant-type:ticket';
/** Renewed this long before it ends: an upload takes a while. */
const EARLY_MS = 5 * 60_000;
/** The page answers a repeated renewal the same way for 10 seconds and takes a
    later one for a stolen token: the second try must arrive within them. */
const RETRY = { count: 1, delayMs: 500 };
const TIMEOUT_MS = 7_000;

export const NOT_SIGNED_IN = 'You are not signed in. Run `gcli login`';
export const SIGN_IN_ENDED = 'Your sign-in has ended. Run `gcli login` again';

interface TokenAnswer {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  error?: string;
}

/** A refusal: asking again does not help. */
class Refused extends Error {}

const ask$ = (
  issuer: string,
  params: Record<string, string>,
  refusal: string,
): Observable<Tokens> =>
  defer(() =>
    fetch(`${issuer}/token`, {
      method: 'POST',
      body: new URLSearchParams({ client_id: CLIENT_ID, ...params }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    }),
  ).pipe(
    switchMap((res) =>
      res.status >= 400 && res.status < 500 && res.status !== 429
        ? throwError(() => new Refused(refusal))
        : (res.json() as Promise<TokenAnswer>),
    ),
    map((a) => {
      if (!a.access_token || !a.refresh_token) {
        throw new Error(`${issuer} did not answer. Try again in a minute`);
      }
      return {
        issuer,
        token: a.access_token,
        refresh: a.refresh_token,
        expiresAt: Date.now() + Number(a.expires_in ?? 0) * 1000,
      };
    }),
    retry({
      count: RETRY.count,
      delay: (e) =>
        e instanceof Refused ? throwError(() => e) : timer(RETRY.delayMs),
    }),
  );

export const readSession$ = (): Observable<Session> =>
  defer(() => readFile(sessionFile, 'utf-8')).pipe(
    map((text) => JSON.parse(text) as Session),
    catchError(() => throwError(() => new Error(NOT_SIGNED_IN))),
  );

/** Whole or not at all, and nobody else on this machine reads it. */
export const saveSession$ = (session: Session): Observable<Session> => {
  const next = `${sessionFile}.${process.pid}`;
  return defer(() => mkdir(mainDirectory, { recursive: true })).pipe(
    switchMap(() => writeFile(next, JSON.stringify(session), { mode: 0o600 })),
    switchMap(() => chmod(next, 0o600)),
    switchMap(() => rename(next, sessionFile)),
    map(() => session),
  );
};

/** What older versions of gcli left: tokens anybody here could read. */
export const forgetLegacyLogin$ = (): Observable<unknown> =>
  forkJoin(legacyLoginFiles.map((f) => defer(() => rm(f, { force: true }))));

const isPrivate = (issuer: string) => {
  const { protocol, hostname } = new URL(issuer);
  return protocol === 'https:' || ['localhost', '127.0.0.1'].includes(hostname);
};

/** The one-time ticket of `gcli login` -> the sign-in. */
export const openSession$ = (
  ticket: string,
  issuer: string = MAIN_ISSUER,
): Observable<Tokens> =>
  isPrivate(issuer)
    ? ask$(
        issuer,
        { grant_type: TICKET_GRANT, ticket },
        'This login code was used or is too old. Run `gcli login` again',
      )
    : throwError(() => new Error(`${issuer} is not https`));

/** Another gcli may have logged in or renewed meanwhile: what is in the file
    then wins, never the answer to an older question. */
const keep$ = (before: Session, tokens: Tokens): Observable<Session> =>
  readSession$().pipe(
    switchMap((now) =>
      now.refresh === before.refresh
        ? saveSession$({ ...now, ...tokens })
        : of(now),
    ),
  );

/** The sign-in with a token that is good for the next minutes. */
export const session$ = (force = false): Observable<Session> =>
  readSession$().pipe(
    switchMap((s) =>
      s.refresh &&
      s.issuer &&
      (force || Date.now() > (s.expiresAt ?? 0) - EARLY_MS)
        ? ask$(
            s.issuer,
            { grant_type: 'refresh_token', refresh_token: s.refresh },
            SIGN_IN_ENDED,
          ).pipe(switchMap((tokens) => keep$(s, tokens)))
        : of(s),
    ),
  );
