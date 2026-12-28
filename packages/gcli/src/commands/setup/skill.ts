import { lstat, mkdir, readdir, readFile, rm, writeFile } from 'fs/promises';
import { join } from 'path';
import { defer, forkJoin, from, Observable, of } from 'rxjs';
import { catchError, map, mergeMap, switchMap, toArray } from 'rxjs/operators';

import { ClaudeHome } from './claude-home';
import { short } from './shell';

const SITE = 'https://lambforge.com/skills';
const TIMEOUT_MS = 20_000;
const AT_ONCE = 6;
/** Names come from the site and become files here. */
const NAME = /^[a-z0-9-]+\.md$/;
/** How every topic file of the skill begins. */
const OURS = '# Lambforge skill';
/** The entry, and the name Claude Code loads it by. */
const ENTRY = 'platform.md';
const LOADED = 'SKILL.md';

const text$ = (file: string): Observable<string> =>
  defer(() =>
    fetch(`${SITE}/${file}`, { signal: AbortSignal.timeout(TIMEOUT_MS) }),
  ).pipe(
    switchMap((res) => {
      if (!res.ok) throw new Error(`${SITE}/${file} answered ${res.status}`);
      return res.text();
    }),
    map((text) => {
      // the site answers an unknown address with its page
      if (/^\s*</.test(text)) throw new Error(`${SITE}/${file} is not there`);
      return text;
    }),
  );

const names$ = (): Observable<string[]> =>
  text$('files.txt').pipe(
    map((list) => list.split(/\r?\n/).filter(Boolean)),
    map((names) => {
      if (!names.includes(ENTRY) || !names.every((n) => NAME.test(n))) {
        throw new Error(`${SITE}/files.txt is not the list of the skill`);
      }
      return names;
    }),
  );

type Files = Map<string, string>;

/** All of them, or nothing is written. */
const download$ = (): Observable<Files> =>
  names$().pipe(
    mergeMap((names) => from(names)),
    mergeMap(
      (name) => text$(name).pipe(map((text): [string, string] => [name, text])),
      AT_ONCE,
    ),
    toArray(),
    map((all) => new Map(all)),
    map((files) => files.set(LOADED, files.get(ENTRY))),
  );

/** Topics that are no longer in the skill. A file of the person's own in
    this folder does not begin like ours and stays. */
const removeOld$ = (dir: string, files: Files): Observable<unknown> =>
  defer(() => readdir(dir)).pipe(
    mergeMap((names) => from(names)),
    mergeMap((name) =>
      NAME.test(name) && !files.has(name)
        ? defer(() => readFile(join(dir, name), 'utf-8')).pipe(
            switchMap((text) =>
              text.startsWith(OURS) ? rm(join(dir, name)) : of(undefined),
            ),
          )
        : of(undefined),
    ),
    toArray(),
  );

const save$ = (dir: string): Observable<string> =>
  download$().pipe(
    switchMap((files) =>
      defer(() => mkdir(dir, { recursive: true })).pipe(
        switchMap(() =>
          forkJoin(
            [...files].map(([name, text]) =>
              defer(() => writeFile(join(dir, name), text)),
            ),
          ),
        ),
        switchMap(() => removeOld$(dir, files)),
        map(() => `${files.size} files in ${short(dir)}`),
      ),
    ),
  );

/** The files that teach Claude Code the platform, as they are today. */
export const saveSkill$ = (home: ClaudeHome): Observable<string> => {
  const dir = join(home.dir, 'skills', 'lambforge');
  return defer(() => lstat(dir)).pipe(
    map((s) => s.isSymbolicLink()),
    catchError(() => of(false)),
    switchMap((linked) =>
      linked
        ? of(`${short(dir)} is a link to your own copy, it stays`)
        : save$(dir),
    ),
  );
};
