import { readdir, readFile, stat } from 'fs/promises';
import { join, relative } from 'path';
import { defer, from, lastValueFrom, Observable, of } from 'rxjs';
import { concatMap, map, switchMap, tap, toArray } from 'rxjs/operators';

import { parseProjectId, projectIdForChange } from '~/helpers';
import { AgentsApi, KnowledgeCollectionRow } from '~/services/agents-api';
import { ui } from '~/services/ui';

import {
  fileToItems,
  KnowledgeFileItem,
  uniqueTitles,
} from './knowledge-files';
import { defined, findAgent$ } from './shared';

/**
 * Knowledge collections (graphql-server plan 52 S2/S3): `gcli
 * agent:knowledge:*`. Push is a sync: the collection ends up holding
 * exactly the items made from the files, and only changed items are
 * re-embedded - safe to run from CI on every commit.
 */

const TEXT_FILES = /\.(md|markdown|mdx|txt|json|csv)$/i;

const print = (json: boolean | undefined, value: unknown, line: () => void) =>
  json ? ui.print(JSON.stringify(value, null, 2)) : line();

const collectionRow = (c: KnowledgeCollectionRow) => ({
  name: c.name,
  title: c.title,
  items: c.items ?? 0,
  agents: c.usedByAgents ?? 0,
  skills: c.usedBySkills ?? 0,
  note: c.builtIn ? 'project memory' : '',
});

/** Every text file under the paths (folders recursively, dot folders skipped). */
export function knowledgeFiles$(paths: string[]): Observable<string[]> {
  const walk = (path: string): Observable<string[]> =>
    defer(() => stat(path)).pipe(
      switchMap((info) =>
        info.isDirectory()
          ? defer(() => readdir(path, { withFileTypes: true })).pipe(
              switchMap((entries) =>
                from(
                  entries
                    .filter(
                      (e) =>
                        !e.name.startsWith('.') && e.name !== 'node_modules',
                    )
                    .map((e) => join(path, e.name)),
                ).pipe(
                  concatMap((child) => walk(child)),
                  toArray(),
                  map((lists) => lists.flat()),
                ),
              ),
            )
          : of(TEXT_FILES.test(path) ? [path] : []),
      ),
    );
  return from(paths).pipe(
    concatMap((p) => walk(p)),
    toArray(),
    map((lists) => Array.from(new Set(lists.flat())).sort()),
  );
}

/** The items of the files; titles show the path relative to `base`. */
export function itemsFromFiles$(
  files: string[],
  base: string,
): Observable<KnowledgeFileItem[]> {
  return from(files).pipe(
    concatMap((file) =>
      defer(() => readFile(file, 'utf8')).pipe(
        map((content) => fileToItems(relative(base, file) || file, content)),
      ),
    ),
    toArray(),
    map((lists) => uniqueTitles(lists.flat())),
  );
}

export const listCollections = (cmd: { project?: string; json?: boolean }) =>
  lastValueFrom(
    parseProjectId(cmd.project).pipe(
      switchMap((projectId) => AgentsApi.collections(projectId)),
      tap((list) =>
        print(cmd.json, list, () => ui.table(list.map(collectionRow))),
      ),
    ),
  );

export const createCollection = (cmd: {
  project?: string;
  name?: string;
  title?: string;
  description?: string;
  json?: boolean;
}) =>
  lastValueFrom(
    projectIdForChange(cmd.project).pipe(
      switchMap((projectId) => {
        if (!cmd.title && !cmd.name) {
          throw new Error('agent:knowledge:create needs --title or --name');
        }
        return AgentsApi.createCollection(
          projectId,
          defined({
            name: cmd.name,
            title: cmd.title ?? cmd.name,
            description: cmd.description,
          }),
        );
      }),
      tap((c) =>
        print(cmd.json, c, () =>
          ui.success(`Collection "${c.name}" created`, 'knowledge'),
        ),
      ),
    ),
  );

export const deleteCollection = (name: string, cmd: { project?: string }) =>
  lastValueFrom(
    projectIdForChange(cmd.project).pipe(
      switchMap((projectId) => AgentsApi.deleteCollection(projectId, name)),
      tap((removed) =>
        removed
          ? ui.success(
              `Collection "${name}" deleted (its items too; removed from agents and skills)`,
              'knowledge',
            )
          : ui.warn(`No collection "${name}" in this project`),
      ),
    ),
  );

export const listItems = (
  collection: string,
  cmd: { project?: string; json?: boolean },
) =>
  lastValueFrom(
    parseProjectId(cmd.project).pipe(
      switchMap((projectId) => AgentsApi.items(projectId, collection)),
      tap((items) =>
        print(cmd.json, items, () =>
          items.length
            ? ui.table(
                items.map((i) => ({
                  title: i.title,
                  id: i.id,
                  chars: i.text.length,
                })),
              )
            : ui.info(`"${collection}" has no items`),
        ),
      ),
    ),
  );

/**
 * `gcli agent:knowledge:push <collection> <path...>`: markdown sections,
 * JSON arrays and text files become items; the collection is synced to
 * them (`--no-prune` keeps items that are not in the files). `--create`
 * makes the collection when it does not exist yet.
 */
export const pushKnowledge = (
  collection: string,
  paths: string[],
  cmd: {
    project?: string;
    prune?: boolean;
    create?: boolean;
    title?: string;
    description?: string;
    dryRun?: boolean;
    json?: boolean;
  },
) =>
  lastValueFrom(
    projectIdForChange(cmd.project).pipe(
      switchMap((projectId) =>
        knowledgeFiles$(paths).pipe(
          switchMap((files) => {
            if (!files.length) {
              throw new Error(
                `No .md, .txt, .json or .csv files in ${paths.join(', ')}`,
              );
            }
            return itemsFromFiles$(files, process.cwd()).pipe(
              map((items) => ({ files, items })),
            );
          }),
          switchMap(({ files, items }) => {
            if (cmd.dryRun) {
              return of({
                dryRun: true,
                files: files.length,
                items: items.map((i) => ({
                  title: i.title,
                  chars: i.text.length,
                })),
              });
            }
            return AgentsApi.collections(projectId).pipe(
              switchMap((list) => {
                if (list.some((c) => c.name === collection)) return of(null);
                if (!cmd.create) {
                  throw new Error(
                    `No collection "${collection}" - add --create, or gcli agent:knowledge:create --name ${collection}`,
                  );
                }
                return AgentsApi.createCollection(
                  projectId,
                  defined({
                    name: collection,
                    title: cmd.title ?? collection,
                    description: cmd.description,
                  }),
                );
              }),
              switchMap(() =>
                AgentsApi.syncItems(
                  projectId,
                  collection,
                  items,
                  cmd.prune !== false,
                ),
              ),
              map((result) => ({ files: files.length, ...result })),
            );
          }),
        ),
      ),
      tap((result) =>
        print(cmd.json, result, () => {
          if ('dryRun' in result) {
            ui.table(result.items);
            ui.info(
              `${result.items.length} item(s) from ${result.files} file(s) - dry run, nothing sent`,
            );
            return;
          }
          ui.success(
            `"${collection}" synced from ${result.files} file(s): ${result.added} added, ${result.updated} updated, ${result.removed} removed, ${result.unchanged} unchanged`,
            'knowledge',
          );
        }),
      ),
    ),
  );

export const searchKnowledge = (
  query: string,
  cmd: {
    project?: string;
    collection?: string[];
    limit?: string;
    json?: boolean;
  },
) =>
  lastValueFrom(
    parseProjectId(cmd.project).pipe(
      switchMap((projectId) => {
        if (!cmd.collection?.length) {
          throw new Error(
            'Give at least one --collection (what an agent with them would find)',
          );
        }
        return AgentsApi.search(
          projectId,
          query,
          cmd.collection,
          cmd.limit ? Number(cmd.limit) : undefined,
        );
      }),
      tap((hits) =>
        print(cmd.json, hits, () =>
          hits.length
            ? ui.table(
                hits.map((h) => ({
                  score: h.score.toFixed(3),
                  collection: h.collection,
                  title: h.title,
                  text: h.text.replace(/\s+/g, ' ').slice(0, 80),
                })),
              )
            : ui.info('Nothing found'),
        ),
      ),
    ),
  );

/** Replaces the agent's collections (no --collection = none). */
export const setAgentKnowledge = (
  agentRef: string,
  cmd: { project?: string; collection?: string[] },
) =>
  lastValueFrom(
    projectIdForChange(cmd.project).pipe(
      switchMap((projectId) => findAgent$(projectId, agentRef)),
      switchMap((agent) =>
        AgentsApi.setAgentKnowledge(agent.id, cmd.collection ?? []).pipe(
          tap(() =>
            ui.success(
              cmd.collection?.length
                ? `Agent "${agent.name}" now searches ${cmd.collection.join(', ')}`
                : `Agent "${agent.name}" has no knowledge collections now`,
              'knowledge',
            ),
          ),
        ),
      ),
    ),
  );
