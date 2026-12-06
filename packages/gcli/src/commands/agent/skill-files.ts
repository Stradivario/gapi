import { dump, load } from 'js-yaml';

/**
 * SKILL.md <-> a project skill (plan 52 S3, `gcli agent:skill:push|pull`).
 * The file is the common skill layout: YAML front matter, then the
 * instructions as markdown.
 *
 *   ---
 *   name: vat-questions
 *   description: VAT rates, thresholds and deadlines in Bulgaria
 *   title: VAT questions          (optional, default = name)
 *   examples: [What is the VAT threshold?]
 *   knowledge: [vat-rules-bg]     (collections opened with the skill)
 *   project-default: false        (auto for every agent of the project)
 *   ---
 *   # How to answer VAT questions
 *   ...
 */
export interface SkillFile {
  name: string;
  title?: string;
  description: string;
  instructions: string;
  examples?: string[];
  knowledge?: string[];
  projectDefault?: boolean;
}

const FRONT_MATTER = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/;

const list = (value: unknown, field: string, file: string) => {
  if (value === undefined || value === null) return undefined;
  const items = Array.isArray(value) ? value : [value];
  if (items.some((v) => typeof v !== 'string' && typeof v !== 'number')) {
    throw new Error(`${file}: "${field}" must be a list of texts`);
  }
  return items.map((v) => String(v).trim()).filter(Boolean);
};

export function parseSkillFile(content: string, file = 'SKILL.md'): SkillFile {
  const match = FRONT_MATTER.exec(content.replace(/^﻿/, ''));
  if (!match) {
    throw new Error(
      `${file}: no front matter - start the file with ---, name: and description:, then ---`,
    );
  }
  const meta = (load(match[1]) ?? {}) as Record<string, unknown>;
  if (typeof meta !== 'object' || Array.isArray(meta)) {
    throw new Error(`${file}: the front matter must be key: value lines`);
  }
  const name = String(meta.name ?? '').trim();
  const description = String(meta.description ?? '').trim();
  if (!name) throw new Error(`${file}: "name" is missing in the front matter`);
  if (!description) {
    throw new Error(
      `${file}: "description" is missing - it says when the agent should load the skill`,
    );
  }
  const instructions = match[2].trim();
  if (!instructions) throw new Error(`${file}: the instructions are empty`);
  const projectDefault = meta['project-default'] ?? meta.projectDefault;
  return {
    name,
    description,
    instructions,
    ...(meta.title ? { title: String(meta.title).trim() } : {}),
    ...(meta.examples !== undefined
      ? { examples: list(meta.examples, 'examples', file) }
      : {}),
    ...(meta.knowledge !== undefined
      ? { knowledge: list(meta.knowledge, 'knowledge', file) }
      : {}),
    ...(projectDefault !== undefined
      ? { projectDefault: projectDefault === true || projectDefault === 'true' }
      : {}),
  };
}

export function formatSkillFile(skill: {
  name: string;
  title?: string | null;
  description?: string | null;
  instructions?: string | null;
  examples?: string[] | null;
  knowledge?: string[] | null;
  projectDefault?: boolean | null;
}): string {
  const meta: Record<string, unknown> = {
    name: skill.name,
    description: skill.description ?? '',
  };
  if (skill.title && skill.title !== skill.name) meta.title = skill.title;
  if (skill.examples?.length) meta.examples = skill.examples;
  if (skill.knowledge?.length) meta.knowledge = skill.knowledge;
  if (skill.projectDefault) meta['project-default'] = true;
  return `---\n${dump(meta, { lineWidth: 100 }).trim()}\n---\n\n${(
    skill.instructions ?? ''
  ).trim()}\n`;
}

/** Only what a push would change on an existing skill ({} = up to date). */
export function skillChanges(
  file: SkillFile,
  current: {
    title?: string | null;
    description?: string | null;
    instructions?: string | null;
    examples?: string[] | null;
    knowledge?: string[] | null;
    projectDefault?: boolean | null;
  },
): Record<string, unknown> {
  const same = (a?: string[] | null, b?: string[] | null) =>
    JSON.stringify(a ?? []) === JSON.stringify(b ?? []);
  const out: Record<string, unknown> = {};
  if (file.title !== undefined && file.title !== (current.title ?? '')) {
    out.title = file.title;
  }
  if (file.description !== (current.description ?? '')) {
    out.description = file.description;
  }
  if (file.instructions !== (current.instructions ?? '').trim()) {
    out.instructions = file.instructions;
  }
  if (file.examples !== undefined && !same(file.examples, current.examples)) {
    out.examples = file.examples;
  }
  if (
    file.knowledge !== undefined &&
    !same(file.knowledge, current.knowledge)
  ) {
    out.knowledge = file.knowledge;
  }
  if (
    file.projectDefault !== undefined &&
    file.projectDefault !== !!current.projectDefault
  ) {
    out.projectDefault = file.projectDefault;
  }
  return out;
}
