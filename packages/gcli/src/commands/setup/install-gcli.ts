import { join } from 'path';
import { forkJoin, Observable, of, throwError } from 'rxjs';
import { map, switchMap } from 'rxjs/operators';

import { run$ } from './shell';

const PACKAGE = '@gapi/gcli';
const VERSION = /^\d+\.\d+\.\d+$/m;

const versionIn = (output: string): string | null =>
  VERSION.exec(output)?.[0] ?? null;

/** Is `a` before `b`? */
export const isOlder = (a: string, b: string): boolean => {
  const [x, y] = [a, b].map((v) => v.split('.').map(Number));
  const i = x.findIndex((n, at) => n !== y[at]);
  return i >= 0 && x[i] < y[i];
};

/** null = no gcli in the person's terminal; '' = one built by hand. */
const installed$ = (): Observable<string | null> =>
  run$('gcli --version').pipe(
    map(({ code, output }) => (code ? null : (versionIn(output) ?? ''))),
  );

/** null = npm did not answer. */
const newest$ = (): Observable<string | null> =>
  run$(`npm view ${PACKAGE} version`).pipe(
    map(({ code, output }) => (code ? null : versionIn(output))),
  );

const whyNot = (output: string): string =>
  /EACCES|EPERM/.test(output)
    ? process.platform === 'win32'
      ? `npm may not write there. Open the terminal as administrator and run: npm i -g ${PACKAGE}`
      : `npm may not write there. Run: sudo npm i -g ${PACKAGE}`
    : output.split('\n').slice(-6).join('\n');

/** Installed, and still not (or an old one) in the terminal. */
const notInPath$ = (found: string | null): Observable<never> =>
  run$('npm prefix -g').pipe(
    switchMap(({ output }) => {
      const dir = process.platform === 'win32' ? output : join(output, 'bin');
      return throwError(
        () =>
          new Error(
            found === null
              ? `gcli is installed in ${dir}, and that folder is not in your PATH. Add it and open a new terminal`
              : `An older gcli (${found}) is found before the one in ${dir}. Remove the older one`,
          ),
      );
    }),
  );

const install$ = (from: string, version: string | null): Observable<string> =>
  run$(`npm i -g "${from}"`).pipe(
    switchMap(({ code, output }) =>
      code ? throwError(() => new Error(whyNot(output))) : installed$(),
    ),
    switchMap((now) =>
      now === null || (version && now && isOlder(now, version))
        ? notInPath$(now)
        : of(`gcli ${now} is installed`),
    ),
  );

/** The gcli that Claude Code starts: there, and the newest one. */
export const installGcli$ = (from?: string): Observable<string> =>
  from
    ? install$(from, null)
    : forkJoin([installed$(), newest$()]).pipe(
        switchMap(([now, newest]) => {
          if (now === '') return of('your own build of gcli stays');
          if (now && !newest) {
            return of(`gcli ${now} stays, npm did not answer`);
          }
          if (now && !isOlder(now, newest)) {
            return of(`gcli ${now} is the newest`);
          }
          return install$(`${PACKAGE}@${newest ?? 'latest'}`, newest);
        }),
      );
