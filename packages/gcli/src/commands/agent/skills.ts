import { lastValueFrom, Observable } from 'rxjs';
import { map, switchMap, tap } from 'rxjs/operators';

import { parseProjectId } from '~/helpers';
import {
  AgentsApi,
  AgentSkillInput,
  ProjectSkillRow,
} from '~/services/agents-api';
import { ui } from '~/services/ui';

import { defined, findAgent$, instructions$ } from './shared';

/** Project skills (graphql-server plan 52): `gcli agent:skill:*`. */

interface SkillFlags {
  project?: string;
  name?: string;
  title?: string;
  description?: string;
  instructions?: string;
  instructionsFile?: string;
  example?: string[];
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
    parseProjectId(cmd.project).pipe(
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
    parseProjectId(cmd.project).pipe(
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
    parseProjectId(cmd.project).pipe(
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
    parseProjectId(cmd.project).pipe(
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
