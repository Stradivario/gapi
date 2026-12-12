import { mkdir, readdir, readFile, stat, writeFile } from 'fs/promises';
import { dirname, join } from 'path';
import { defer, from, lastValueFrom, Observable, of } from 'rxjs';
import {
  catchError,
  concatMap,
  map,
  switchMap,
  tap,
  toArray,
} from 'rxjs/operators';

import { parseProjectId, projectIdForChange } from '~/helpers';
import {
  AgentsApi,
  AgentSkillInput,
  ProjectSkillRow,
} from '~/services/agents-api';
import { ui } from '~/services/ui';

import { defined, findAgent$, instructions$ } from './shared';
import {
  formatSkillFile,
  parseSkillFile,
  skillChanges,
  SkillFile,
} from './skill-files';

/** Project skills (graphql-server plan 52): `gcli agent:skill:*`. */

interface SkillFlags {
  project?: string;
  name?: string;
  title?: string;
  description?: string;
  instructions?: string;
  instructionsFile?: string;
  example?: string[];
  knowledge?: string[];
  projectDefault?: boolean;
  json?: boolean;
}

const print = (json: boolean | undefined, value: unknown, line: () => void) =>
  json ? ui.print(JSON.stringify(value, null, 2)) : line();

const isId = (v: string) => /^[a-f0-9]{24}$/i.test(v);

export const skillRow = (s: ProjectSkillRow) => ({
  name: s.name,
  title: s.title,
  id: s.id,
  default: s.projectDefault ? 'yes' : 'no',
  agents: s.usedBy ?? 0,
  version: s.version,
});

/** A skill of the project by id or name. */
export function findSkill$(
  projectId: string,
  ref: string,
): Observable<ProjectSkillRow> {
  return AgentsApi.skills(projectId).pipe(
    map((skills) => {
      const skill = skills.find((s) =>
        isId(ref) ? s.id === ref : s.name === ref,
      );
      if (!skill) {
        throw new Error(
          `No skill "${ref}" in this project - see gcli agent:skill:list`,
        );
      }
      return skill;
    }),
  );
}

/** `name` or `name:mode` (mode `always` | `auto`, default auto). */
export function parseSkillRef(value: string): {
  ref: string;
  mode: 'always' | 'auto';
} {
  const [ref, mode = 'auto'] = value.split(':');
  if (mode !== 'always' && mode !== 'auto') {
    throw new Error(
      `"${value}": the mode after ":" is always or auto (e.g. invoices:always)`,
    );
  }
  return { ref, mode };
}

const payload$ = (cmd: SkillFlags) =>
  instructions$(cmd).pipe(
    map((instructions) =>
      defined({
        name: cmd.name,
        title: cmd.title,
        description: cmd.description,
        instructions,
        examples: cmd.example,
        knowledge: cmd.knowledge,
        projectDefault: cmd.projectDefault,
      }),
    ),
  );

export const listSkills = (cmd: { project?: string; json?: boolean }) =>
  lastValueFrom(
    parseProjectId(cmd.project).pipe(
      switchMap((projectId) => AgentsApi.skills(projectId)),
      tap((skills) =>
        print(cmd.json, skills, () =>
          skills.length
            ? ui.table(skills.map(skillRow))
            : ui.info('No skills yet - gcli agent:skill:create --help'),
        ),
      ),
    ),
  );

export const createSkill = (cmd: SkillFlags) =>
  lastValueFrom(
    projectIdForChange(cmd.project).pipe(
      switchMap((projectId) =>
        payload$(cmd).pipe(
          switchMap((skill) => {
            if (!cmd.title && !cmd.name) {
              throw new Error('agent:skill:create needs --title or --name');
            }
            if (skill.instructions === undefined) {
              throw new Error(
                'agent:skill:create needs --instructions or --instructions-file',
              );
            }
            return AgentsApi.createSkill(projectId, skill);
          }),
        ),
      ),
      tap((skill) =>
        print(cmd.json, skill, () =>
          ui.success(`Skill "${skill.name}" created (${skill.id})`, 'skill'),
        ),
      ),
    ),
  );

export const updateSkill = (ref: string, cmd: SkillFlags) =>
  lastValueFrom(
    projectIdForChange(cmd.project).pipe(
      switchMap((projectId) => findSkill$(projectId, ref)),
      switchMap((existing) =>
        payload$(cmd).pipe(
          switchMap((skill) => {
            if (!Object.keys(skill).length) {
              throw new Error(
                'Nothing to change - see gcli agent:skill:update --help',
              );
            }
            return AgentsApi.updateSkill(existing.id, skill);
          }),
        ),
      ),
      tap((skill) =>
        print(cmd.json, skill, () =>
          ui.success(
            `Skill "${skill.name}" updated (version ${skill.version ?? '?'})`,
            'skill',
          ),
        ),
      ),
    ),
  );

export const removeSkill = (ref: string, cmd: { project?: string }) =>
  lastValueFrom(
    projectIdForChange(cmd.project).pipe(
      switchMap((projectId) => findSkill$(projectId, ref)),
      switchMap((skill) =>
        AgentsApi.removeSkill(skill.id).pipe(
          tap(() =>
            ui.success(
              `Skill "${skill.name}" deleted (and removed from its agents)`,
              'skill',
            ),
          ),
        ),
      ),
    ),
  );

/** Replaces the agent's skill list with the `--skill` flags given. */
export const setAgentSkills = (
  agentRef: string,
  cmd: { project?: string; skill?: string[]; projectSkills?: boolean },
) =>
  lastValueFrom(
    projectIdForChange(cmd.project).pipe(
      switchMap((projectId) =>
        findAgent$(projectId, agentRef).pipe(
          switchMap((agent) =>
            AgentsApi.skills(projectId).pipe(
              map((skills) => {
                const list: AgentSkillInput[] = (cmd.skill ?? []).map((v) => {
                  const { ref, mode } = parseSkillRef(v);
                  const skill = skills.find((s) =>
                    isId(ref) ? s.id === ref : s.name === ref,
                  );
                  if (!skill) {
                    throw new Error(
                      `No skill "${ref}" in this project - see gcli agent:skill:list`,
                    );
                  }
                  return { skillId: skill.id, mode };
                });
                return { agent, list };
              }),
            ),
          ),
        ),
      ),
      switchMap(({ agent, list }) =>
        AgentsApi.setAgentSkills(agent.id, list, cmd.projectSkills).pipe(
          tap(() =>
            ui.success(
              list.length
                ? `Agent "${agent.name}" now has ${list.length} skill(s)`
                : `Agent "${agent.name}" has no skills of its own now`,
              'skill',
            ),
          ),
        ),
      ),
    ),
  );

// ------------------------------------------------ SKILL.md files (plan 52 S3)

/** A SKILL.md, or the SKILL.md candidates in a folder (`<dir>/SKILL.md`,
    `<dir>/<name>/SKILL.md`); `existing$` keeps the ones that exist. */
export function skillFiles$(path: string): Observable<string[]> {
  return defer(() => stat(path)).pipe(
    switchMap((info) =>
      info.isDirectory()
        ? defer(() => readdir(path, { withFileTypes: true })).pipe(
            map((entries) => [
              join(path, 'SKILL.md'),
              ...entries
                .filter((e) => e.isDirectory())
                .map((e) => join(path, e.name, 'SKILL.md')),
            ]),
          )
        : of([path]),
    ),
  );
}

const existing$ = (files: string[]) =>
  from(files).pipe(
    concatMap((file) =>
      defer(() => stat(file)).pipe(
        map(() => file as string | null),
        catchError(() => of(null)),
      ),
    ),
    toArray(),
    map((list) => list.filter((f): f is string => !!f)),
  );

/**
 * `gcli agent:skill:push <path...>`: create or update skills from SKILL.md
 * files, matched by `name`. An unchanged skill is left alone (no new
 * version).
 */
export const pushSkills = (
  paths: string[],
  cmd: { project?: string; dryRun?: boolean; json?: boolean },
) =>
  lastValueFrom(
    projectIdForChange(cmd.project).pipe(
      switchMap((projectId) =>
        from(paths).pipe(
          concatMap((p) => skillFiles$(p)),
          toArray(),
          map((lists) => lists.flat()),
          switchMap((files) => existing$(files)),
          switchMap((files) => {
            if (!files.length) {
              throw new Error(
                `No SKILL.md found in ${paths.join(', ')} - give a SKILL.md or a folder of <name>/SKILL.md`,
              );
            }
            return from(files).pipe(
              concatMap((file) =>
                defer(() => readFile(file, 'utf8')).pipe(
                  map((content) => parseSkillFile(content, file)),
                ),
              ),
              toArray(),
            );
          }),
          switchMap((skills: SkillFile[]) => {
            const names = skills.map((s) => s.name);
            const twice = names.find((n, i) => names.indexOf(n) !== i);
            if (twice) {
              throw new Error(`Two SKILL.md files are named "${twice}"`);
            }
            return AgentsApi.skills(projectId).pipe(
              switchMap((current) =>
                from(skills).pipe(
                  concatMap((file) => {
                    const found = current.find((c) => c.name === file.name);
                    if (!found) {
                      return cmd.dryRun
                        ? of({ name: file.name, result: 'would create' })
                        : AgentsApi.createSkill(
                            projectId,
                            defined({ ...file }),
                          ).pipe(
                            map(() => ({ name: file.name, result: 'created' })),
                          );
                    }
                    const change = skillChanges(file, found);
                    if (!Object.keys(change).length) {
                      return of({ name: file.name, result: 'up to date' });
                    }
                    return cmd.dryRun
                      ? of({
                          name: file.name,
                          result: `would update ${Object.keys(change).join(', ')}`,
                        })
                      : AgentsApi.updateSkill(found.id, change).pipe(
                          map((s) => ({
                            name: file.name,
                            result: `updated (version ${s.version ?? '?'})`,
                          })),
                        );
                  }),
                  toArray(),
                ),
              ),
            );
          }),
        ),
      ),
      tap((rows) =>
        print(cmd.json, rows, () => {
          ui.table(rows);
          ui.success(
            `${rows.length} skill(s) checked${cmd.dryRun ? ' (dry run, nothing changed)' : ''}`,
            'skill',
          );
        }),
      ),
    ),
  );

/** `gcli agent:skill:pull <skill> [file]`: a skill as a SKILL.md. */
export const pullSkill = (
  ref: string,
  file: string | undefined,
  cmd: { project?: string },
) =>
  lastValueFrom(
    parseProjectId(cmd.project).pipe(
      switchMap((projectId) => findSkill$(projectId, ref)),
      map((skill) => ({ skill, content: formatSkillFile(skill) })),
      switchMap(({ skill, content }) =>
        file
          ? of(
              // a .md path is the file; anything else is a folder for it
              file.endsWith('.md') ? file : join(file, 'SKILL.md'),
            ).pipe(
              concatMap((target) =>
                defer(() => mkdir(dirname(target), { recursive: true })).pipe(
                  concatMap(() => defer(() => writeFile(target, content))),
                  map(() => target),
                ),
              ),
              tap((target) =>
                ui.success(
                  `Skill "${skill.name}" written to ${target}`,
                  'skill',
                ),
              ),
            )
          : defer(() => {
              ui.print(content);
              return of(undefined);
            }),
      ),
    ),
  );
