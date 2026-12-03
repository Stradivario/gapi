import { firstValueFrom, lastValueFrom, of } from 'rxjs';

import {
  AgentAssertionGuard,
  SignedInAgentGuard,
} from '../src/agent-assertion.guard';
import { AgentsService } from '../src/agents.service';
import { AgentsOptions } from '../src/agents.tokens';
import { assertion, JWKS_URL, PROJECT, stubJwks } from './helpers';

const service = (options: Partial<AgentsOptions> = {}, sdk?: any) => {
  const s = new AgentsService({
    projectId: PROJECT,
    jwksUrl: JWKS_URL,
    ...options,
  } as AgentsOptions);
  if (sdk) (s as any).sdk = sdk;
  return s;
};

describe('AgentsService - who is asking', () => {
  beforeEach(() => stubJwks());

  it("tells an agent assertion from your own users' tokens", () => {
    const s = service();
    expect(s.isAgentAssertion(assertion())).toBe(true);
    expect(
      s.isAgentAssertion(
        'Bearer eyJhbGciOiJSUzI1NiJ9.eyJpc3MiOiJodHRwczovL3NlY3VyZXRva2VuLmdvb2dsZS5jb20veCJ9.c2ln',
      ),
    ).toBe(false);
    expect(s.isAgentAssertion('')).toBe(false);
    expect(s.isAgentAssertion(undefined)).toBe(false);
    expect(s.isAgentAssertion('lfk_secret')).toBe(false);
  });

  it('identify: null for a non-agent token, the identity for a valid assertion', async () => {
    const s = service({ audience: 'https://mcp.test' });
    expect(
      await firstValueFrom(s.identify('Bearer some-firebase-token')),
    ).toBeNull();
    const agent = await firstValueFrom(s.identify(assertion()));
    expect(agent).toMatchObject({
      subject: 'user-1',
      projectId: PROJECT,
      agent: { id: 'a1', name: 'Accountant' },
      conversationId: 'c1',
      anonymous: false,
      claims: { email: 'u@test' },
    });
  });

  it.each([
    ['another project', { pid: 'p2' }, 'another project'],
    ['expired', { exp: Math.floor(Date.now() / 1000) - 3600 }, 'expired'],
    ['another audience', { aud: 'https://other.test' }, 'another audience'],
  ])('refuses %s', async (_, overrides, why) => {
    const s = service({ audience: 'https://mcp.test' });
    await expect(
      firstValueFrom(s.identify(assertion(overrides))),
    ).rejects.toThrow(why);
  });

  it('refuses a tampered assertion', async () => {
    const [h, , sig] = assertion().split('.');
    const forged = Buffer.from(
      JSON.stringify({
        iss: 'lambforge',
        typ: 'agent-assertion',
        sub: 'admin',
        pid: PROJECT,
        exp: 9e9,
      }),
    ).toString('base64url');
    await expect(
      firstValueFrom(service().identify(`${h}.${forged}.${sig}`)),
    ).rejects.toThrow('bad signature');
  });

  it('context() never errors: a bad assertion becomes agentError', async () => {
    const s = service();
    expect(await firstValueFrom(s.context(undefined))).toEqual({ agent: null });
    const bad = await firstValueFrom(s.context(assertion({ pid: 'p2' })));
    expect(bad.agent).toBeNull();
    expect(bad.agentError).toMatch('another project');
  });
});

describe('guards', () => {
  beforeEach(() => stubJwks());

  it('passes with context.agent from the request handler', async () => {
    const agent = { subject: 'u', anonymous: false } as any;
    await expect(
      new AgentAssertionGuard(service()).canActivate({ agent }),
    ).resolves.toBe(true);
  });

  it("verifies lazily from the context's Authorization header and stores the identity", async () => {
    const context: any = { headers: { authorization: assertion() } };
    await expect(
      new AgentAssertionGuard(service()).canActivate(context),
    ).resolves.toBe(true);
    expect(context.agent.subject).toBe('user-1');
  });

  it("refuses without an assertion, and with the handler's error", async () => {
    const guard = new AgentAssertionGuard(service());
    await expect(guard.canActivate({ user: { id: 'x' } })).rejects.toThrow(
      'for Lambforge agents',
    );
    await expect(
      guard.canActivate({
        agent: null,
        agentError: 'agent-assertion: expired',
      }),
    ).rejects.toThrow('expired');
  });

  it('SignedInAgentGuard refuses anonymous visitors', async () => {
    const guard = new SignedInAgentGuard(service());
    await expect(
      guard.canActivate({ agent: { anonymous: true } }),
    ).rejects.toThrow('sign in');
    await expect(
      guard.canActivate({ agent: { anonymous: false } }),
    ).resolves.toBe(true);
  });
});

describe('AgentsService.createSession', () => {
  const sdk = () => ({
    sessions: {
      create: jest.fn(() => of({ token: 't', expiresAt: 'x', agents: [] })),
    },
  });

  it("mints a session for the context's user with claims", async () => {
    const lf = sdk();
    const s = service(
      {
        subject: (ctx) => ctx.user?.id,
        claims: (ctx) => Promise.resolve({ companyId: ctx.user.companyId }),
        ttlSeconds: 900,
      },
      lf,
    );
    const token = await lastValueFrom(
      s.createSession({ user: { id: 'u1', companyId: 'c9' } }),
    );
    expect(token.token).toBe('t');
    expect(lf.sessions.create).toHaveBeenCalledWith({
      subject: 'u1',
      claims: { companyId: 'c9' },
      ttlSeconds: 900,
    });
  });

  it('refuses a guest', async () => {
    const lf = sdk();
    const s = service({ subject: (ctx) => ctx.user?.id ?? null }, lf);
    await expect(
      lastValueFrom(s.createSession({ user: null })),
    ).rejects.toThrow('sign in first');
    expect(lf.sessions.create).not.toHaveBeenCalled();
  });

  it('keeps asked agents inside options.agents', async () => {
    const lf = sdk();
    const s = service({ subject: () => of('u1'), agents: ['Accountant'] }, lf);
    await lastValueFrom(s.createSession({}, ['Accountant', 'Other']));
    expect(lf.sessions.create).toHaveBeenLastCalledWith({
      subject: 'u1',
      agents: ['Accountant'],
    });
    await lastValueFrom(s.createSession({}));
    expect(lf.sessions.create).toHaveBeenLastCalledWith({
      subject: 'u1',
      agents: ['Accountant'],
    });
    await expect(lastValueFrom(s.createSession({}, ['Other']))).rejects.toThrow(
      'is allowed here',
    );
  });

  it('explains a missing apiKey', () => {
    expect(() => service({ subject: () => 'u' }).lambforge).toThrow('apiKey');
  });
});
