import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { of } from 'rxjs';

import { pushKnowledge } from '../src/commands/agent/knowledge';
import {
  fileToItems,
  ITEM_TEXT_MAX,
  splitLongText,
  uniqueTitles,
} from '../src/commands/agent/knowledge-files';
import {
  formatSkillFile,
  parseSkillFile,
  skillChanges,
} from '../src/commands/agent/skill-files';
import { pullSkill, pushSkills } from '../src/commands/agent/skills';
import { GraphqlClienAPI } from '../src/services/gql-client';
import { ui } from '../src/services/ui';

const PROJECT = 'a'.repeat(24);

const SKILL_MD = `---
name: vat-questions
description: VAT rates, thresholds and deadlines in Bulgaria
examples:
  - What is the VAT threshold?
knowledge: [vat-rules-bg]
---

# How to answer

Quote the article.
`;

describe('SKILL.md files (plan 52 S3)', () => {
  it('parses the front matter and the instructions', () => {
    expect(parseSkillFile(SKILL_MD)).toEqual({
      name: 'vat-questions',
      description: 'VAT rates, thresholds and deadlines in Bulgaria',
      instructions: '# How to answer\n\nQuote the article.',
      examples: ['What is the VAT threshold?'],
      knowledge: ['vat-rules-bg'],
    });
  });

  it('refuses a file without name, description or front matter', () => {
    expect(() => parseSkillFile('# just text')).toThrow(/no front matter/);
    expect(() => parseSkillFile('---\ndescription: x\n---\nbody')).toThrow(
      /"name" is missing/,
    );
    expect(() => parseSkillFile('---\nname: x\n---\nbody')).toThrow(
      /"description" is missing/,
    );
  });

  it('round-trips through formatSkillFile', () => {
    const skill = parseSkillFile(SKILL_MD);
    expect(parseSkillFile(formatSkillFile(skill))).toEqual(skill);
  });

  it('skillChanges lists only what differs', () => {
    const file = parseSkillFile(SKILL_MD);
    expect(
      skillChanges(file, {
        description: file.description,
        instructions: file.instructions,
        examples: file.examples,
        knowledge: file.knowledge,
      }),
    ).toEqual({});
    expect(
      skillChanges(file, {
        description: 'old',
        instructions: file.instructions,
        knowledge: [],
      }),
    ).toEqual({
      description: file.description,
      examples: file.examples,
      knowledge: ['vat-rules-bg'],
    });
  });
});

describe('files -> knowledge items (plan 52 S3)', () => {
  it('one item per markdown section, titled by file and heading path', () => {
    const items = fileToItems(
      'legal/vat.md',
      '# VAT\nintro\n## Threshold\nEUR 51 130\n```\n# not a heading\n```\n## Rates\n20 %',
    );
    expect(items.map((i) => i.title)).toEqual([
      'legal/vat.md › VAT',
      'legal/vat.md › Threshold',
      'legal/vat.md › Rates',
    ]);
    expect(items[1].text).toContain('# not a heading');
  });

  it('JSON arrays and plain files', () => {
    expect(
      fileToItems('a.json', JSON.stringify([{ title: 'T', text: 'x' }])),
    ).toEqual([{ title: 'T', text: 'x' }]);
    expect(() => fileToItems('a.json', '{}')).toThrow(/array/);
    expect(
      fileToItems(
        'b.json',
        JSON.stringify({ items: [{ name: 'N', content: 'c' }] }),
      ),
    ).toEqual([{ title: 'N', text: 'c' }]);
    expect(
      fileToItems(
        'c.csv',
        'title,text\nRate,"20 %, standard"\n,"line one\nline two"',
      ),
    ).toEqual([
      { title: 'Rate', text: '20 %, standard' },
      { title: 'line one', text: 'line one\nline two' },
    ]);
    expect(() => fileToItems('d.csv', 'a,b\n1,2')).toThrow(/"text" column/);
    expect(fileToItems('notes.txt', ' hello ')).toEqual([
      { title: 'notes.txt', text: 'hello' },
    ]);
  });

  it('long sections are split at paragraphs; titles made unique', () => {
    const para = 'x'.repeat(3000);
    const parts = splitLongText([para, para, para].join('\n\n'));
    expect(parts).toHaveLength(2);
    expect(parts.every((p) => p.length <= ITEM_TEXT_MAX)).toBe(true);
    expect(
      uniqueTitles([
        { title: 'A', text: '1' },
        { title: 'A', text: '2' },
      ]).map((i) => i.title),
    ).toEqual(['A', 'A (2)']);
  });
});

describe('gcli agent:skill:push|pull and agent:knowledge:push', () => {
  let calls: { query: string; variables: Record<string, unknown> }[];
  let dir: string;
  const skills = [
    {
      id: 'c'.repeat(24),
      name: 'vat-questions',
      description: 'old',
      instructions: '# How to answer\n\nQuote the article.',
      version: 1,
    },
  ];
  beforeEach(() => {
    calls = [];
    dir = mkdtempSync(join(tmpdir(), 'gcli-s3-'));
    jest.spyOn(GraphqlClienAPI, 'query').mockImplementation((({
      query,
      variables,
    }: {
      query: string;
      variables: Record<string, unknown>;
    }) => {
      calls.push({ query, variables });
      if (query.includes('projectSkills('))
        return of({ projectSkills: skills });
      if (query.includes('createProjectSkill'))
        return of({ createProjectSkill: { id: 'n', name: 'new' } });
      if (query.includes('updateProjectSkill'))
        return of({ updateProjectSkill: { ...skills[0], version: 2 } });
      if (query.includes('knowledgeCollections('))
        return of({
          knowledgeCollections: [{ id: 'default', name: 'default' }],
        });
      if (query.includes('createKnowledgeCollection'))
        return of({ createKnowledgeCollection: { id: 'k', name: 'legal' } });
      if (query.includes('syncKnowledgeItems'))
        return of({
          syncKnowledgeItems: {
            added: 2,
            updated: 0,
            removed: 0,
            unchanged: 0,
          },
        });
      return of({});
    }) as never);
    for (const m of ['success', 'warn', 'info', 'print', 'table'] as const) {
      jest.spyOn(ui, m).mockImplementation(() => undefined as never);
    }
  });
  afterEach(() => jest.restoreAllMocks());

  const sent = (field: string) => calls.filter((c) => c.query.includes(field));

  it('push updates only the changed fields; a new name is created', async () => {
    mkdirSync(join(dir, 'vat-questions'));
    writeFileSync(join(dir, 'vat-questions', 'SKILL.md'), SKILL_MD);
    mkdirSync(join(dir, 'invoices'));
    writeFileSync(
      join(dir, 'invoices', 'SKILL.md'),
      '---\nname: invoices\ndescription: Drafting invoices\n---\nSteps',
    );
    mkdirSync(join(dir, 'empty-folder'));
    await pushSkills([dir], { project: PROJECT });
    expect(sent('updateProjectSkill')[0].variables).toEqual({
      id: skills[0].id,
      skill: {
        description: 'VAT rates, thresholds and deadlines in Bulgaria',
        examples: ['What is the VAT threshold?'],
        knowledge: ['vat-rules-bg'],
      },
    });
    expect(sent('createProjectSkill')[0].variables.skill).toMatchObject({
      name: 'invoices',
      instructions: 'Steps',
    });
  });

  it('pull writes SKILL.md into a folder', async () => {
    await pullSkill('vat-questions', join(dir, 'out'), { project: PROJECT });
    const written = readFileSync(join(dir, 'out', 'SKILL.md'), 'utf8');
    expect(parseSkillFile(written).name).toBe('vat-questions');
  });

  it('knowledge push: needs --create for a new collection, then syncs with prune', async () => {
    writeFileSync(join(dir, 'vat.md'), '# VAT\nrate\n## Threshold\nEUR 51 130');
    await expect(
      pushKnowledge('legal', [dir], { project: PROJECT }),
    ).rejects.toThrow(/--create/);
    await pushKnowledge('legal', [dir], { project: PROJECT, create: true });
    expect(sent('createKnowledgeCollection')).toHaveLength(1);
    const sync = sent('syncKnowledgeItems')[0].variables;
    expect(sync.collection).toBe('legal');
    expect(sync.prune).toBe(true);
    expect((sync.items as { title: string }[]).map((i) => i.title)).toEqual([
      expect.stringMatching(/vat\.md › VAT$/),
      expect.stringMatching(/vat\.md › Threshold$/),
    ]);
  });
});

describe('markdown tables (plan 52 S3)', () => {
  it('padding is dropped and a split table repeats its header', () => {
    const { compactTableRow } = jest.requireActual(
      '../src/commands/agent/knowledge-files',
    );
    expect(compactTableRow('| Rule        | Source   |')).toBe(
      '| Rule | Source |',
    );
    expect(compactTableRow('| ----------- | :------: |')).toBe('| --- | --- |');
    const rows = Array.from(
      { length: 400 },
      (_, i) => `| rule ${i} ${'x'.repeat(40)} | art. ${i} |`,
    );
    const items = fileToItems(
      'r.md',
      ['## Rules', '| Rule | Source |', '| --- | --- |', ...rows].join('\n'),
    );
    expect(items.length).toBeGreaterThan(1);
    for (const item of items.slice(1)) {
      expect(item.text.startsWith('| Rule | Source |\n| --- | --- |')).toBe(
        true,
      );
    }
  });
});
