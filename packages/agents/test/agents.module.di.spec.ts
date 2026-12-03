import { Container, ON_REQUEST_HANDLER } from '@gapi/core';

import { AgentAssertionGuard } from '../src/agent-assertion.guard';
import { AgentsModule } from '../src/agents.module';
import { AgentsService } from '../src/agents.service';
import { assertion, JWKS_URL, stubJwks } from './helpers';

// the real rxdi container: forRoot registers, Container.get resolves
describe('AgentsModule.forRoot in the container', () => {
  beforeAll(() => {
    AgentsModule.forRoot({ projectId: 'p1', jwksUrl: JWKS_URL, context: true });
  });
  beforeEach(() => stubJwks());

  it('resolves the service (no apiKey = no SDK) and the guard', () => {
    const service = Container.get(AgentsService);
    expect(service).toBeInstanceOf(AgentsService);
    expect(() => service.lambforge).toThrow('apiKey');
    expect(Container.get(AgentAssertionGuard)).toBeInstanceOf(
      AgentAssertionGuard,
    );
  });

  it('the request handler puts the verified agent on the context', async () => {
    const handler = Container.get(ON_REQUEST_HANDLER) as any;
    const next = jest.fn((ctx) => ctx);
    const ctx = await handler(next, {
      headers: { authorization: assertion({ pid: 'p1' }) },
    });
    expect(ctx.agent.subject).toBe('user-1');
    const guest = await handler(next, { headers: {} });
    expect(guest).toEqual({ agent: null });
  });
});
