import { ON_REQUEST_HANDLER } from '@gapi/core';

import { AgentSessionController } from '../src/agent-session.controller';
import { agentsModuleConfig } from '../src/agents.module';

const provided = (m: { providers: any[] }, token: unknown) =>
  m.providers.find((p: any) => p && p.provide === token);

describe('AgentsModule.forRoot config', () => {
  it('verify-only: no schema fields, no request handler', () => {
    const m = agentsModuleConfig({ projectId: 'p1' });
    expect(m.controllers).toEqual([]);
    expect(provided(m, ON_REQUEST_HANDLER)).toBeUndefined();
  });

  it('context: true registers the request handler', () => {
    const m = agentsModuleConfig({ projectId: 'p1', context: true });
    expect(typeof provided(m, ON_REQUEST_HANDLER).useFactory()).toBe(
      'function',
    );
  });

  it('apiKey + subject adds Query.agentSession', () => {
    const m = agentsModuleConfig({
      projectId: 'p1',
      apiKey: 'lfk_test',
      subject: (ctx) => ctx.user?.id,
    });
    expect(m.controllers).toEqual([AgentSessionController]);
  });

  it('refuses a missing projectId, and an apiKey without subject', () => {
    expect(() => agentsModuleConfig({} as any)).toThrow('projectId');
    expect(() =>
      agentsModuleConfig({ projectId: 'p1', apiKey: 'lfk_x' }),
    ).toThrow('subject');
  });
});
