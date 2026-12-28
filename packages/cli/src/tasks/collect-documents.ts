import * as glob from 'glob';
import {
  applyTransforms,
  loadDocument,
  resolveFragments,
} from 'graphql-document-collector';
import * as systemPath from 'path';
import { defer, forkJoin, Observable, of } from 'rxjs';
import { map, switchMap } from 'rxjs/operators';
import { promisify } from 'util';

type Path = Pick<typeof systemPath, 'sep'>;

/** A pattern as glob knows it: `/` on every system. `\` stays an escape
    where it is not the separator. */
export const globPattern = (
  pattern: string,
  path: Path = systemPath,
): string => (path.sep === '\\' ? pattern.replace(/\\/g, '/') : pattern);

/**
 * The files of a folder first, then its folders one by one: the order of
 * graphql-document-collector, so a regenerated file does not move around.
 */
export const inTreeOrder = (files: string[]): string[] => {
  const ordered = (paths: string[][]): string[][] => [
    ...paths.filter(({ length }) => length === 1),
    ...[
      ...new Set(paths.filter((p) => p.length > 1).map(([folder]) => folder)),
    ].flatMap((folder) =>
      ordered(
        paths
          .filter((p) => p.length > 1 && p[0] === folder)
          .map(([, ...rest]) => rest),
      ).map((rest) => [folder, ...rest]),
    ),
  ];
  return ordered(files.map((file) => file.split('/'))).map((p) => p.join('/'));
};

/**
 * Every document that matches, by its path from `folder` with `/`, with the
 * fragments it uses added. The library's own loader splits what glob finds by
 * the separator of the system, and glob always answers with `/`: on Windows
 * the folders were lost.
 */
export const collectDocuments = (
  folder: string,
  pattern: string,
): Observable<Record<string, unknown>> =>
  defer(() => promisify(glob)(globPattern(pattern), { cwd: folder })).pipe(
    map((files) =>
      inTreeOrder(files.map((file) => systemPath.posix.normalize(file))),
    ),
    switchMap((files) =>
      (files.length
        ? forkJoin(files.map((f) => loadDocument(systemPath.join(folder, f))))
        : of([])
      ).pipe(
        map((documents) =>
          applyTransforms(
            {
              kind: 'DocumentDirectory',
              name: { kind: 'Name', value: '' },
              documents,
              directories: [],
            } as never,
            resolveFragments,
          ),
        ),
        map(({ documents }) =>
          Object.fromEntries(documents.map((doc, i) => [files[i], doc])),
        ),
      ),
    ),
  );
