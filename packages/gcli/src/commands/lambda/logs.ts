import {
  defer,
  EMPTY,
  lastValueFrom,
  Observable,
  of,
  throwError,
  timer,
} from 'rxjs';
import {
  catchError,
  concatMap,
  exhaustMap,
  map,
  switchMap,
  tap,
} from 'rxjs/operators';

import { isMongoId, parseProjectId, resolveClusterId } from '~/helpers';
import {
  GraphqlClienAPI,
  LogLevel,
  LogLine,
  LogPage,
} from '~/services/gql-client';
import { Logger } from '~/services/log';

import { loadSpec } from './helpers/load-spec';

const LEVELS: LogLevel[] = ['debug', 'info', 'warn', 'error'];
const FOLLOW_EVERY_MS = 3000;

interface LogsCommand {
  spec?: string;
  name?: string;
  project?: string;
  lambda?: string;
  clusterId?: string;
  clusterName?: string;
  follow?: boolean;
  since?: string;
  level?: string;
  grep?: string;
  limit?: string;
}

interface Target {
  projectId: string;
  lambdaName: string;
  clusterId?: string | null;
}

const lineKey = (l: LogLine) => `${l.time}|${l.pod ?? ''}|${l.message}`;

const print = (lines: LogLine[]) =>
  lines.forEach((l) =>
    Logger.log(`${l.time} ${l.level ? `${l.level} ` : ''}${l.message}`),
  );

/** Which lambda: --lambda <id>, or --name (spec) in --project. */
const resolveTarget = (cmd: LogsCommand): Observable<Target> => {
  if (cmd.lambda) {
    return isMongoId(cmd.lambda).pipe(
      switchMap((id) =>
        GraphqlClienAPI.getLambda(id, ['name', 'projectId', 'clusterId']),
      ),
      map((l) => ({
        projectId: l.projectId,
        lambdaName: l.name,
        clusterId: l.clusterId ?? null,
      })),
    );
  }
  return loadSpec(cmd.spec).pipe(
    map((spec) =>
      typeof cmd.name === 'string'
        ? cmd.name
        : (spec.function?.name ?? spec.name),
    ),
    concatMap((name) =>
      !name
        ? throwError(
            () => 'unable-to-load-lambda-logs: give --name or --lambda',
          )
        : parseProjectId(cmd.project).pipe(
            catchError((error) =>
              throwError(() =>
                cmd.project
                  ? error
                  : `No project id try with "gcli use --project your-project-id" to specify one  \n Hint: "gcli lambda:logs --name ${name} --project your-project-id"`,
              ),
            ),
            switchMap((projectId) =>
              resolveClusterId(projectId, {
                clusterId: cmd.clusterId,
                clusterName: cmd.clusterName,
              }).pipe(
                map((clusterId) => ({
                  projectId,
                  lambdaName: name as string,
                  clusterId: clusterId ?? null,
                })),
              ),
            ),
          ),
    ),
  );
};

/** New lines every 3 s after `newest`; the cursor is inclusive, so lines
    on the newest timestamp already printed are skipped. */
const follow = (
  target: Target,
  filters: { text?: string | null; level?: LogLevel | null },
  newest: string | null,
): Observable<LogLine[]> =>
  defer(() => {
    let cursor = newest ?? new Date().toISOString();
    let atCursor = new Set<string>();
    return timer(FOLLOW_EVERY_MS, FOLLOW_EVERY_MS).pipe(
      exhaustMap(() =>
        GraphqlClienAPI.searchLogs({
          ...target,
          ...filters,
          after: cursor,
          limit: 1000,
        }).pipe(
          map((page: LogPage) => {
            const lines = [...page.lines]
              .reverse()
              .filter((l) => !atCursor.has(lineKey(l)));
            if (page.newest && page.newest !== cursor) {
              cursor = page.newest;
              atCursor = new Set();
            }
            lines
              .filter((l) => l.time === cursor)
              .forEach((l) => atCursor.add(lineKey(l)));
            return lines;
          }),
          // a missed poll is retried by the next one
          catchError(() => of([] as LogLine[])),
        ),
      ),
    );
  });

/**
 * gcli lambda:logs - a lambda's runtime lines from the platform log store
 * (feature logs, graphql-server plan 59), oldest first; `-f` keeps
 * printing new lines. Build output is lambda:build:log.
 */
export default (cmd: LogsCommand) => {
  const level = (cmd.level ?? '').toLowerCase() as LogLevel;
  if (cmd.level && !LEVELS.includes(level)) {
    throw new Error(`--level must be one of ${LEVELS.join(', ')}`);
  }
  const filters = {
    text: cmd.grep || null,
    level: cmd.level ? level : null,
  };
  return lastValueFrom(
    resolveTarget(cmd).pipe(
      switchMap((target) =>
        GraphqlClienAPI.searchLogs({
          ...target,
          ...filters,
          from: cmd.since || '1h',
          limit: Math.min(Number(cmd.limit) || 200, 1000),
        }).pipe(
          tap((page) => {
            if (!page.lines.length && !cmd.follow) {
              const filtered = filters.text || filters.level;
              Logger.log(
                `No lines for ${target.lambdaName} in the last ${cmd.since || '1h'}${
                  filtered
                    ? ' with these filters'
                    : ' (try a longer --since, or -f and call the lambda)'
                }`,
              );
            }
            print([...page.lines].reverse());
          }),
          switchMap((page) =>
            cmd.follow
              ? follow(target, filters, page.newest ?? null).pipe(tap(print))
              : EMPTY,
          ),
        ),
      ),
    ),
    { defaultValue: undefined },
  );
};
