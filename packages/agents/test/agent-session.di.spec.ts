import { Container } from '@gapi/core';
import { lastValueFrom, of } from 'rxjs';

import { AgentSessionController } from '../src/agent-session.controller';
import { AgentsModule } from '../src/agents.module';
import { AgentsService } from '../src/agents.service';

describe('Query.agentSession (apiKey + subject)', () => {
  beforeAll(() => {
    AgentsModule.forRoot({
      projectId: 'p1',
      apiKey: 'lfk_test',
      subject: (ctx) => ctx.user?.id,
      claims: (ctx) => ({ companyId: ctx.user?.companyId }),
    });
  });

  it('mints a session for the signed-in user through the SDK', async () => {
    const service = Container.get(AgentsService);
    const create = jest
      .spyOn(service.lambforge.sessions, 'create')
      .mockReturnValue(of({ token: 'jwt', expiresAt: 'soon', agents: [] }));
    const controller = Container.get(AgentSessionController);
    // @Query makes the method return the field descriptor; resolve = the original
    const field: any = (controller.agentSession as any)();
    const out = field.resolve.call(
      controller,
      null,
      { agents: ['Accountant'] },
      { user: { id: 'u1', companyId: 'c1' } },
    );
    const answer: any = await lastValueFrom(out);
    expect(answer.token).toBe('jwt');
    expect(create).toHaveBeenCalledWith({
      subject: 'u1',
      claims: { companyId: 'c1' },
      agents: ['Accountant'],
    });
  });
});
