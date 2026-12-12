import { existsSync, readFileSync } from 'fs';
import { dirname, join, resolve } from 'path';

import { loadYaml } from '~/commands/lambda/helpers/yaml-schema';

/**
 * Which project a command works on (feature project-guard, 2026-12-12).
 *
 * Until now gcli took `--project` or else the global `gcli project:use`
 * file. A hand deploy of Legends followed a global default that pointed at
 * another project and created its lambdas THERE. Now:
 *
 *   1. `--project`
 *   2. `project.id` of the nearest lambforge.yaml, walking up from the
 *      current folder (a repo-root lambforge.yaml covers every app below it)
 *   3. the global `gcli project:use`
 *
 * and a command that CHANGES something refuses a `--project` that is not the
 * folder's project (`--force-project` overrides), refuses a folder whose
 * `project.name` is not the real project's name, and prints the project it
 * works on (`projectForChange` in ~/helpers).
 */

export interface ProjectPin {
  id: string;
  name?: string;
  /** the lambforge.yaml that pinned it */
  file: string;
}

export type ProjectSource = 'flag' | 'yaml' | 'default';

export interface PickedProject {
  id: string;
  source: ProjectSource;
  pin?: ProjectPin;
  /** the global `project:use` value, when there is one */
  defaultId?: string;
}

const SPEC_FILES = ['lambforge.yaml', 'lambforge.yml'];

/** `project: { id, name }` (or a bare `project: <id>`) of one file. A file
    that does not parse, or has no project, pins nothing. */
export const readProjectPin = (
  file: string,
  read: (file: string) => string = (f) => readFileSync(f, 'utf-8'),
): ProjectPin | undefined => {
  const parsed = tryLoad(() => loadYaml<Record<string, unknown>>(read(file)));
  const project = parsed?.project as
    | string
    | { id?: unknown; name?: unknown }
    | undefined;
  const id =
    typeof project === 'string'
      ? project
      : typeof project?.id === 'string'
        ? project.id
        : undefined;
  if (!id?.trim()) return undefined;
  const name =
    typeof project === 'object' && typeof project?.name === 'string'
      ? project.name
      : undefined;
  return { id: id.trim(), ...(name ? { name } : {}), file };
};

const tryLoad = <T>(load: () => T): T | undefined => {
  try {
    return load();
  } catch {
    return undefined;
  }
};

/** The nearest lambforge.yaml with a `project`, from `startDir` up to the
    filesystem root. A lambforge.yaml WITHOUT one does not stop the walk. */
export const findProjectPin = (
  startDir: string = process.cwd(),
  exists: (file: string) => boolean = existsSync,
  read?: (file: string) => string,
): ProjectPin | undefined => {
  let dir = resolve(startDir);
  for (;;) {
    for (const name of SPEC_FILES) {
      const file = join(dir, name);
      const pin = exists(file) ? readProjectPin(file, read) : undefined;
      if (pin) return pin;
    }
    const parent = dirname(dir);
    if (parent === dir) return undefined;
    dir = parent;
  }
};

/** flag > folder (lambforge.yaml) > global default. */
export const pickProject = (input: {
  flag?: string;
  pin?: ProjectPin;
  defaultId?: string;
}): PickedProject | undefined => {
  const flag = input.flag?.trim();
  const defaultId = input.defaultId?.trim() || undefined;
  const base = { pin: input.pin, defaultId };
  if (flag) return { id: flag, source: 'flag', ...base };
  if (input.pin) return { id: input.pin.id, source: 'yaml', ...base };
  if (defaultId) return { id: defaultId, source: 'default', ...base };
  return undefined;
};

/** Why a changing command must stop, or undefined. */
export const projectConflict = (
  picked: PickedProject,
  options: { force?: boolean; realName?: string },
): string | undefined => {
  const pin = picked.pin;
  if (!pin || options.force) return undefined;
  if (picked.id !== pin.id) {
    return (
      `This folder belongs to project ${pin.name ?? pin.id} (${pin.id}, ${pin.file}), ` +
      `but the command targets ${picked.id}. Run it from the right folder, ` +
      `or add --force-project if you really mean the other project.`
    );
  }
  if (pin.name && options.realName && pin.name !== options.realName) {
    return (
      `${pin.file} says project "${pin.name}", but ${pin.id} is "${options.realName}". ` +
      `Fix project.name or project.id there (or add --force-project).`
    );
  }
  return undefined;
};

export const describeSource = (picked: PickedProject): string =>
  picked.source === 'flag'
    ? '--project'
    : picked.source === 'yaml'
      ? (picked.pin?.file ?? 'lambforge.yaml')
      : 'gcli project:use';

/* `--force-project` is a global flag: main() takes it out of argv before
   commander sees it, so every command accepts it without declaring it. */
const guard = { force: process.env.LAMBFORGE_FORCE_PROJECT === '1' };

export const FORCE_PROJECT_FLAG = '--force-project';

export const takeForceProjectFlag = (argv: string[]): string[] => {
  guard.force =
    argv.includes(FORCE_PROJECT_FLAG) ||
    process.env.LAMBFORGE_FORCE_PROJECT === '1';
  return argv.filter((a) => a !== FORCE_PROJECT_FLAG);
};

export const isProjectForced = () => guard.force;
