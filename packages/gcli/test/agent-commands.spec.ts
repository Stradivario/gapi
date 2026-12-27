import { of } from 'rxjs';

import { create, publish, update } from '../src/commands/agent/agents';
import { createKey } from '../src/commands/agent/keys';
import { collect, findAgent$ } from '../src/commands/agent/shared';
import { GraphqlClienAPI } from '../src/services/gql-client';
import { ui } from '../src/services/ui';

const PROJECT = 'a'.repeat(24);
const agents = [
  { id: 'b'.repeat(24), name: 'Support', type: 'SUPPORT', embed: null },
  { id: 'c'.repeat(24), name: 'Sales', type: 'SALES', embed: null },
];

describe('gcli agent:* (plan 51)', () => {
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
      if (query.includes('updateAgentEmbed')) {
        return of({
          updateAgentEmbed: {
            ...agents[0],
            embed: { ...(variables.embed as object) },
          },
        });
      }
      if (query.includes('createProjectAgent'))
        return of({ createProjectAgent: agents[0] });
      if (query.includes('updateProjectAgent'))
        return of({ updateProjectAgent: agents[0] });
      if (query.includes('createAgentKey')) {
        return of({
          createAgentKey: {
            key: 'lfk_once',
            agentKey: { id: 'k', name: 'srv' },
          },
        });
      }
      return of({});
    }) as never);
    for (const m of ['success', 'warn', 'info', 'print', 'table'] as const) {
      jest.spyOn(ui, m).mockImplementation(() => undefined as never);
    }
  });
  afterEach(() => jest.restoreAllMocks());

  it('collect: repeated and comma-separated values', () => {
    expect(collect('a, b', collect('c'))).toEqual(['c', 'a', 'b']);
  });

  it('finds an agent by name, type (any case) or id; explains a miss', async () => {
    const byName = await findAgent$(PROJECT, 'Sales').toPromise();
    const byType = await findAgent$(PROJECT, 'support').toPromise();
    const byId = await findAgent$(PROJECT, 'c'.repeat(24)).toPromise();
    expect([byName?.name, byType?.name, byId?.name]).toEqual([
      'Sales',
      'Support',
      'Sales',
    ]);
    await expect(findAgent$(PROJECT, 'Nope').toPromise()).rejects.toThrow(
      /agent:list/,
    );
  });

  it('update sends only the flags given; nothing given is refused', async () => {
    await update('Support', { project: PROJECT, tools: ['ListInvoices'] });
    expect(calls[calls.length - 1].variables).toEqual({
      id: 'b'.repeat(24),
      payload: { tools: ['ListInvoices'] },
    });
    await expect(update('Support', { project: PROJECT })).rejects.toThrow(
      /Nothing to change/,
    );
  });

  it('create --kind audio needs no instructions and picks the audio model', async () => {
    const audio = { project: PROJECT, name: 'Listener', type: 'LISTENER' };
    await create({ ...audio, kind: 'audio', language: 'bg' });
    expect(calls[calls.length - 1].variables).toEqual({
      projectId: PROJECT,
      payload: {
        name: 'Listener',
        type: 'LISTENER',
        kind: 'audio',
        language: 'bg',
        instructions: '',
        modelName: 'audio/openai/whisper-large-v3',
      },
    });
    await expect(create(audio)).rejects.toThrow(/--instructions/);
    await update('Support', { project: PROJECT, language: 'none' });
    expect(calls[calls.length - 1].variables).toMatchObject({
      payload: { language: null },
    });
  });

  it('publish: origins and identity; a publish without sites warns', async () => {
    await publish('Support', {
      project: PROJECT,
      origin: ['https://app.example.com'],
      identity: 'forward',
      maxMessages: '20',
    });
    expect(calls[calls.length - 1].variables).toEqual({
      agentId: 'b'.repeat(24),
      embed: {
        published: true,
        allowedOrigins: ['https://app.example.com'],
        identity: 'forward',
        maxMessagesPerConversation: 20,
      },
    });
    // commander passes the Command as a third argument: it must not reach
    // the request (it is circular - JSON.stringify threw)
    const command: Record<string, unknown> = {};
    command.self = command;
    await publish(
      'Support',
      { project: PROJECT, maxMessageLength: '60000' },
      command,
    );
    expect(calls[calls.length - 1].variables).toEqual({
      agentId: 'b'.repeat(24),
      embed: { published: true, maxMessageLength: 60000 },
    });
    expect(() =>
      JSON.stringify(calls[calls.length - 1].variables),
    ).not.toThrow();
    await publish('Support', { project: PROJECT });
    expect(ui.warn).toHaveBeenCalledWith(
      expect.stringMatching(/No allowed sites/),
      'agent',
    );
    await publish('Support', { project: PROJECT }, false);
    expect(calls[calls.length - 1].variables).toEqual({
      agentId: 'b'.repeat(24),
      embed: { published: false },
    });
  });

  it('key:create: secret keys need scopes, publishable keys need sites; the key is printed once', async () => {
    expect(() => createKey({ project: PROJECT, name: 'x' })).toThrow(/--scope/);
    expect(() =>
      createKey({ project: PROJECT, name: 'x', kind: 'publishable' }),
    ).toThrow(/--origin/);
    expect(() =>
      createKey({ project: PROJECT, name: 'x', kind: 'root' }),
    ).toThrow(/--kind/);
    await createKey({
      project: PROJECT,
      name: 'srv',
      scope: ['agents:session'],
    });
    expect(calls[calls.length - 1].variables).toMatchObject({
      projectId: PROJECT,
      name: 'srv',
      kind: 'secret',
      scopes: ['agents:session'],
    });
    expect(ui.print).toHaveBeenCalledWith('lfk_once');
    // plan 68: secret agent keys still work, but servers are pointed at API keys
    expect(ui.info).toHaveBeenCalledWith(
      expect.stringMatching(/gcli token:create/),
      'agent-key',
    );
  });
});
