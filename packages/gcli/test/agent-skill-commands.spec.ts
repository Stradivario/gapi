import { of } from 'rxjs';

import {
  createSkill,
  parseSkillRef,
  setAgentSkills,
  updateSkill,
} from '../src/commands/agent/skills';
import { GraphqlClienAPI } from '../src/services/gql-client';
import { ui } from '../src/services/ui';

const PROJECT = 'a'.repeat(24);
const agents = [{ id: 'b'.repeat(24), name: 'Support', type: 'SUPPORT' }];
const skills = [
  { id: 'c'.repeat(24), name: 'invoices', version: 2 },
  { id: 'd'.repeat(24), name: 'refunds', version: 1 },
];

describe('gcli agent:skill:* (plan 52)', () => {
  let calls: { query: string; variables: Record<string, unknown> }[];
  beforeEach(() => {
    calls = [];
    jest.spyOn(GraphqlClienAPI, 'query').mockImplementation((({
      query,
      variables,
    }: {
      query: string;
      variables: Record<string, unknown>;
    }) => {
      calls.push({ query, variables });
      if (query.includes('listProjectAgents'))
        return of({ listProjectAgents: agents });
      if (query.includes('projectSkills('))
        return of({ projectSkills: skills });
      if (query.includes('createProjectSkill'))
        return of({ createProjectSkill: { id: 'e', name: 'new-one' } });
      if (query.includes('updateProjectSkill'))
        return of({ updateProjectSkill: { ...skills[0], version: 3 } });
      if (query.includes('setAgentSkills')) return of({ setAgentSkills: true });
      return of({});
    }) as never);
    for (const m of ['success', 'warn', 'info', 'print', 'table'] as const) {
      jest.spyOn(ui, m).mockImplementation(() => undefined as never);
    }
  });
  afterEach(() => jest.restoreAllMocks());

  const last = (field: string) =>
    calls.filter((c) => c.query.includes(field)).pop();

  it('parseSkillRef: name, name:always, refuses another mode', () => {
    expect(parseSkillRef('invoices')).toEqual({
      ref: 'invoices',
      mode: 'auto',
    });
    expect(parseSkillRef('invoices:always')).toEqual({
      ref: 'invoices',
      mode: 'always',
    });
    expect(() => parseSkillRef('invoices:never')).toThrow(/always or auto/);
  });

  it('create sends only the flags given and needs instructions', async () => {
    await createSkill({
      project: PROJECT,
      title: 'New one',
      instructions: 'Do it',
      example: ['How?'],
    });
    expect(last('createProjectSkill')?.variables).toEqual({
      projectId: PROJECT,
      skill: { title: 'New one', instructions: 'Do it', examples: ['How?'] },
    });
    await expect(
      createSkill({ project: PROJECT, title: 'No body' }),
    ).rejects.toThrow(/--instructions/);
  });

  it('update finds the skill by name and sends a partial change', async () => {
    await updateSkill('invoices', { project: PROJECT, description: 'When' });
    expect(last('updateProjectSkill')?.variables).toEqual({
      id: skills[0].id,
      skill: { description: 'When' },
    });
    await expect(
      updateSkill('missing', { project: PROJECT, description: 'x' }),
    ).rejects.toThrow(/No skill "missing"/);
  });

  it('set resolves names to ids with their mode', async () => {
    await setAgentSkills('Support', {
      project: PROJECT,
      skill: ['invoices:always', 'refunds'],
      projectSkills: false,
    });
    expect(last('setAgentSkills')?.variables).toEqual({
      agentId: agents[0].id,
      skills: [
        { skillId: skills[0].id, mode: 'always' },
        { skillId: skills[1].id, mode: 'auto' },
      ],
      useProjectSkills: false,
    });
  });
});
