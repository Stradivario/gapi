/* eslint-disable @typescript-eslint/no-explicit-any */
import { Command } from 'commander';
import { defer, lastValueFrom, Observable, of, throwError } from 'rxjs';
import { catchError, map, switchMap } from 'rxjs/operators';

import { readFileAsObservable } from './commands/lambda/helpers/read-file';
import { endCommand } from './end';
import {
  describeSource,
  findProjectPin,
  isProjectForced,
  PickedProject,
  pickProject,
  projectConflict,
  ProjectSource,
} from './project/project-pin';
import { GraphqlClienAPI } from './services/gql-client';
import { Logger } from './services/log';
import { ui } from './services/ui';
import { projectDirectory } from './types';

export class CustomError extends Error {
  get name(): string {
    return this.constructor.name;
  }
}

export class ExitCodeError extends CustomError {
  readonly code: number;

  constructor(code: number, command?: string) {
    if (command) {
      super(`Command '${command}' exited with code ${code}`);
    } else {
      super(`Child exited with code ${code}`);
    }
    this.code = code;
  }
}

/** The command already told the user what went wrong (e.g. a failed
    build with its log tail): exit with the code, print nothing more. */
export class ReportedError extends CustomError {
  readonly code: number;

  constructor(message: string, code = 1) {
    super(message);
    this.code = code;
  }
}

/** What went wrong (unless the command has said it), and the exit code. */
const failCommand = (error: Error): void => {
  if (error instanceof ReportedError) {
    endCommand(error.code);
  } else if (error instanceof ExitCodeError) {
    Logger.error(error.message);
    endCommand(error.code);
  } else {
    Logger.error(error);
    endCommand(1);
  }
};

/** The action of a command: loaded when it is called, ended when it is done. */
export function lazy(
  getActionFunc: () => Promise<(...args: any[]) => Promise<unknown>>,
): (...args: any[]) => Promise<void> {
  return (...args) =>
    lastValueFrom(
      defer(getActionFunc).pipe(
        switchMap((action) => action(...args)),
        map(() => endCommand()),
        catchError((e) => of(failCommand(e as Error))),
      ),
    );
}

export const isMongoId = (mongoId: string) =>
  of(mongoId.trim()).pipe(
    switchMap((id) =>
      of(new RegExp('^[0-9a-fA-F]{24}$').test(id)).pipe(
        switchMap((isMongoId) =>
          isMongoId ? of(id) : throwError(() => `not-valid-id`),
        ),
      ),
    ),
  );

/** The project a command works on: `--project`, else the nearest
    lambforge.yaml's `project.id`, else the global `gcli project:use`
    (feature project-guard; ~/project/project-pin). */
export function resolveProject(
  projectId?: string,
  startDir: string = process.cwd(),
): Observable<PickedProject> {
  return readFileAsObservable(projectDirectory).pipe(
    catchError(() => of('')),
    map((defaultId) =>
      pickProject({
        flag: projectId,
        pin: findProjectPin(startDir),
        defaultId: typeof defaultId === 'string' ? defaultId : undefined,
      }),
    ),
    switchMap((picked) =>
      picked
        ? isMongoId(picked.id).pipe(map((id) => ({ ...picked, id })))
        : throwError(() => 'no-id-provided'),
    ),
  );
}

export function parseProjectId(
  projectId?: string,
  startDir: string = process.cwd(),
) {
  return resolveProject(projectId, startDir).pipe(map((picked) => picked.id));
}

/**
 * The project of a command that CHANGES something: as `resolveProject`, and
 * then it stops when `--project` is not the folder's project or the folder's
 * `project.name` is not the real name (unless --force-project), and prints
 * `Project: <name> (<id>) - from <where>`.
 */
export function projectForChange(
  projectId?: string,
  startDir: string = process.cwd(),
): Observable<{ id: string; name?: string; source: ProjectSource }> {
  return resolveProject(projectId, startDir).pipe(
    switchMap((picked) =>
      GraphqlClienAPI.getProject(picked.id).pipe(
        map((project) => ({
          picked,
          name: project?.name as string | undefined,
        })),
      ),
    ),
    switchMap(({ picked, name }) => {
      const conflict = projectConflict(picked, {
        force: isProjectForced(),
        realName: name,
      });
      if (conflict) return throwError(() => new Error(conflict));
      ui.info(
        `Project: ${ui.bold(name ?? picked.id)} (${picked.id}) - from ${describeSource(picked)}`,
      );
      if (
        picked.source !== 'default' &&
        picked.defaultId &&
        picked.defaultId !== picked.id
      ) {
        ui.info(`gcli project:use (${picked.defaultId}) is not used here`);
      }
      return of({ id: picked.id, name, source: picked.source });
    }),
  );
}

/**
 * Resolves the clusterId disambiguation hint every clusterId-aware command
 * accepts. `clusterId` is the authoritative field (a project's clusters are
 * really identified by their Mongo _id) and always wins when both are
 * given - `clusterName` is a convenience for humans writing/reading
 * lambforge.yaml or typing a flag, since a project's cluster NAMES are
 * unique too (name + projectId is enough to resolve one unambiguously).
 *
 * `undefined` passes through as `undefined` (each backend query/mutation
 * gives that its own meaning - usually "no hint"/"every cluster"), and an
 * explicit `''` (some commands use it to mean "the shared cluster only")
 * passes through unchanged too - only a genuinely empty/unset `clusterId`
 * falls through to trying `clusterName`.
 */
export function resolveClusterId(
  projectId: string,
  hint: { clusterId?: string | null; clusterName?: string | null },
): Observable<string | undefined> {
  if (hint.clusterId != null) {
    return of(hint.clusterId);
  }
  if (!hint.clusterName) {
    return of(undefined);
  }
  return GraphqlClienAPI.projectClusters(projectId).pipe(
    map((clusters) => clusters.find((c) => c.name === hint.clusterName)),
    switchMap((cluster) =>
      cluster?.id
        ? of(cluster.id)
        : throwError(
            () =>
              `No cluster named "${hint.clusterName}" found in this project - run "gcli cluster:list --project ${projectId}" to see available clusters.`,
          ),
    ),
  );
}

export function outputAllHelp(cmd: Command) {
  cmd.outputHelp();
  cmd.commands.forEach((subCmd) => {
    Logger.info('\n--- Subcommand: ' + subCmd.name() + ' ---');
    outputAllHelp(subCmd);
  });
}

/** `projectForChange` for callers that need only the id. */
export const projectIdForChange = (
  projectId?: string,
  startDir: string = process.cwd(),
): Observable<string> =>
  projectForChange(projectId, startDir).pipe(map((project) => project.id));
