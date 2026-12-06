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
            },
          ],
        });
      if (query.includes('updateAgentKey'))
        return of({
          updateAgentKey: { id: KEY, name: 'server', scopes: variables.scopes },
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
});
