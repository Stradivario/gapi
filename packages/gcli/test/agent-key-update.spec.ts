import { of } from 'rxjs';

import { createKey, updateKey } from '../src/commands/agent/keys';
import { GraphqlClienAPI } from '../src/services/gql-client';
import { ui } from '../src/services/ui';

const PROJECT = 'a'.repeat(24);
const KEY = 'b'.repeat(24);

/* owner 2026-12-06: add embeddings:create to the key a server already uses */
describe('gcli agent:key:update', () => {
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
      if (query.includes('listAgentKeys'))
        return of({
          listAgentKeys: [
            {
              id: KEY,
              name: 'server',
              scopes: ['agents:session', 'knowledge:manage'],
              agents: ['a1'],
            },
          ],
        });
      if (query.includes('listProjectAgents'))
        return of({
          listProjectAgents: [
            { id: 'a1', name: 'Legal summarizer', type: 'LEGAL_SUMMARIZER' },
            { id: 'a2', name: 'Reminder writer', type: 'REMINDER_WRITER' },
          ],
        });
      if (query.includes('updateAgentKey'))
        return of({
          updateAgentKey: {
            id: KEY,
            name: 'server',
            scopes: variables.scopes,
            agents: variables.agents,
          },
        });
      return of({});
    }) as never);
    for (const m of ['success', 'warn', 'info', 'print', 'table'] as const) {
      jest.spyOn(ui, m).mockImplementation(() => undefined as never);
    }
  });
  afterEach(() => jest.restoreAllMocks());

  const update = () => calls.find((c) => c.query.includes('updateAgentKey'));

  it('--add-scope keeps the current scopes and adds the new one', async () => {
    await updateKey(KEY, { project: PROJECT, addScope: ['embeddings:create'] });
    expect(update()?.variables).toMatchObject({
      id: KEY,
      scopes: ['agents:session', 'knowledge:manage', 'embeddings:create'],
    });
  });

  it('--remove-scope and --scope; unknown scopes and nothing-to-change refused', async () => {
    await updateKey(KEY, {
      project: PROJECT,
      removeScope: ['knowledge:manage'],
    });
    expect(update()?.variables.scopes).toEqual(['agents:session']);
    calls = [];
    await updateKey(KEY, { scope: ['agents:session', 'embeddings:create'] });
    expect(calls.some((c) => c.query.includes('listAgentKeys'))).toBe(false);
    expect(update()?.variables.scopes).toEqual([
      'agents:session',
      'embeddings:create',
    ]);
    expect(() => updateKey(KEY, { addScope: ['root'] })).toThrow(
      /Unknown scope/,
    );
    expect(() => updateKey(KEY, {})).toThrow(/Nothing to change/);
  });

  it('agent:key:create accepts the newer scopes', async () => {
    jest.spyOn(GraphqlClienAPI, 'query').mockReturnValue(
      of({
        createAgentKey: { key: 'lfk_x', agentKey: { id: KEY, name: 'n' } },
      }) as never,
    );
    await expect(
      createKey({
        project: PROJECT,
        name: 'n',
        scope: ['embeddings:create', 'skills:manage'],
      }),
    ).resolves.toBeDefined();
  });

  // Accountant 2026-12-07: a second agent on the key its server already has
  it('--add-agent by type keeps the current agents and scopes', async () => {
    await updateKey(KEY, { project: PROJECT, addAgent: ['REMINDER_WRITER'] });
    expect(update()?.variables).toMatchObject({
      id: KEY,
      agents: ['a1', 'a2'],
    });
    expect(update()?.variables.scopes).toBeUndefined();
  });

  it('--agent replaces the list, --remove-agent by name, --all-agents = []', async () => {
    await updateKey(KEY, {
      project: PROJECT,
      agent: ['a2', 'Legal summarizer'],
    });
    expect(update()?.variables.agents).toEqual(['a2', 'a1']);
    calls = [];
    await updateKey(KEY, {
      project: PROJECT,
      addAgent: ['a2'],
      removeAgent: ['Legal summarizer'],
    });
    expect(update()?.variables.agents).toEqual(['a2']);
    calls = [];
    await updateKey(KEY, { project: PROJECT, allAgents: true });
    expect(update()?.variables.agents).toEqual([]);
  });

  it('refuses an unknown agent and an empty result', async () => {
    await expect(
      updateKey(KEY, { project: PROJECT, addAgent: ['nobody'] }),
    ).rejects.toThrow('No agent "nobody"');
    await expect(
      updateKey(KEY, { project: PROJECT, removeAgent: ['a1'] }),
    ).rejects.toThrow('leaves no agent');
  });
});
