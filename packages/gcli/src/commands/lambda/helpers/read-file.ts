import { readFile, writeFile } from 'fs';
import { defer } from 'rxjs';
import { promisify } from 'util';

/* Lazy (defer): the file is read when subscribed. An eager `from(promise)`
   that is created but never subscribed (parseProjectId on a path that does
   not need it) rejected unhandled when ~/.graphql-server/project is missing
   - every CI run, where the gapi Publish tests failed on it (2026-12-07). */
export const readFileAsObservable = (file: string) =>
  defer(() => promisify(readFile)(file, { encoding: 'utf-8' }));

export const writeFileAsObservable = (file: string, body: string | Buffer) =>
  defer(() => promisify(writeFile)(file, body, { encoding: 'utf-8' }));
