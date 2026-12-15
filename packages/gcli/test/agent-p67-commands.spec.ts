import { of } from 'rxjs';

import { update } from '../src/commands/agent/agents';
import {
  budgetInput,
  deleteBudget,
  setBudget,
} from '../src/commands/agent/budgets';
import { money, parseTag } from '../src/commands/agent/shared';
import { usage, usageQuery, usageRows } from '../src/commands/agent/usage';
import {
  armRows,
  experiment,
  experimentArgs,
  experimentResults,
  listVersions,
  restore,
} from '../src/commands/agent/versions';
import {
  createWebhook,
  listDeliveries,
  redeliver,
  rotateWebhook,
  updateWebhook,
} from '../src/commands/agent/webhooks';
import { GraphqlClienAPI } from '../src/services/gql-client';
import { ui } from '../src/services/ui';

const PROJECT = 'a'.repeat(24);
const A1 = 'b'.repeat(24);
const A2 = 'c'.repeat(24);
const agents = [
  { id: A1, name: 'Tutor', type: 'TUTOR', embed: null },
  { id: A2, name: 'Grader', type: 'GRADER', embed: null },
];
const report = {
  from: '2026-12-01',
  to: '2026-12-15',
  currency: 'EUR',
  totals: {
    totalTokens: 12345,
    promptTokens: 10000,
    completionTokens: 2345,
    cachedTokens: 100,
    costAmount: 1.5,
    listCostAmount: 1.5,
    conversations: 3,
    requests: 9,
  },
  days: [{ date: '2026-12-01', costAmount: 1.5, requests: 9 }],
  agents: [
    { agentId: A1, name: 'Tutor', modelName: 'm/flash', costAmount: 1.5 },
  ],
  models: [{ modelName: 'm/flash', costAmount: 1.5, totalTokens: 12345 }],
  subjects: [{ subject: 'u1', costAmount: 1 }],
  tags: [{ key: 'school', value: 'sofia-12', costAmount: 1 }],
};

/* plan 67 J - gcli agent:usage, budgets, webhooks, versions, update flags */
describe('gcli agent:* (plan 67)', () => {
  let calls: { query: string; variables: Record<string, unknown> }[];
  let printed: string[];
  beforeEach(() => {
    calls = [];
    printed = [];
    jest.spyOn(GraphqlClienAPI, 'query').mockImplementation((({
      query,
      variables,
    }: {
      query: string;
      variables: Record<string, unknown>;
    }) => {
      calls.push({ query, variables });
      const has = (name: string) => query.includes(`${name}(`);
      if (has('listProjectAgents')) return of({ listProjectAgents: agents });
      if (has('projectAgentUsageCsv'))
        return of({ projectAgentUsageCsv: 'group,costAmount\nm/flash,1.5\n' });
      if (has('projectAgentUsage')) return of({ projectAgentUsage: report });
      if (has('projectAgentConversationUsage'))
        return of({
          projectAgentConversationUsage: {
            items: [
              {
                id: 'conv1',
                subject: 'u1',
                title: 'Fractions',
                models: ['m/flash'],
                messageCount: 4,
                usage: { requests: 2, totalTokens: 900, costAmount: 0.02 },
              },
            ],
            nextCursor: 'next',
          },
        });
      if (has('setAgentBudget'))
        return of({
          setAgentBudget: { id: 'bud', ...(variables.budget as object) },
        });
      if (has('deleteAgentBudget')) return of({ deleteAgentBudget: true });
      if (has('createAgentWebhook') || has('rotateAgentWebhookSecret')) {
        const field = has('createAgentWebhook')
          ? 'createAgentWebhook'
          : 'rotateAgentWebhookSecret';
        return of({
          [field]: {
            secret: 'whsec_once',
            webhook: { id: 'wh1', name: 'hooks.example.com', events: [] },
          },
        });
      }
      if (has('updateAgentWebhook'))
        return of({
          updateAgentWebhook: { id: 'wh1', name: 'n', active: false },
        });
      if (has('agentWebhookDeliveries'))
        return of({
          agentWebhookDeliveries: {
            items: [{ id: 'd1', event: 'answer.finished', status: 'failed' }],
            nextCursor: null,
          },
        });
      if (has('redeliverAgentWebhook'))
        return of({
          redeliverAgentWebhook: { id: 'd1', event: 'x', status: 'pending' },
        });
      if (has('projectAgentInstructionVersions'))
        return of({
          projectAgentInstructionVersions: [
            { version: 2, instructions: 'new', current: true },
            { version: 1, instructions: 'old text', current: false },
          ],
        });
      if (has('restoreProjectAgentInstructions'))
        return of({
          restoreProjectAgentInstructions: {
            ...agents[0],
            instructionVersion: 3,
          },
        });
      if (has('setProjectAgentExperiment'))
        return of({
          setProjectAgentExperiment: { ...agents[0], instructionVersion: 2 },
        });
      if (has('projectAgentExperiment'))
        return of({
          projectAgentExperiment: {
            active: true,
            versionA: 2,
            versionB: 1,
            split: 20,
            arms: [
              {
                version: 2,
                answers: 10,
                costPerAnswer: 0.01,
                feedback: { up: 3, down: 1, satisfaction: 0.75 },
              },
              { version: 1, answers: 2, costPerAnswer: 0.02, feedback: null },
            ],
          },
        });
      if (has('updateProjectAgent'))
        return of({ updateProjectAgent: agents[0] });
      if (has('updateAgentEmbed')) return of({ updateAgentEmbed: agents[0] });
      return of({});
    }) as never);
    for (const m of ['success', 'warn', 'info', 'table', 'summary'] as const) {
      jest.spyOn(ui, m).mockImplementation(() => undefined as never);
    }
    jest.spyOn(ui, 'print').mockImplementation(((t: string) => {
      printed.push(t);
    }) as never);
  });
  afterEach(() => jest.restoreAllMocks());

  const call = (name: string) =>
    calls.find((c) => c.query.includes(`${name}(`));

  describe('agent:usage', () => {
    it('validates the flags before any request', () => {
      expect(() => usageQuery({ by: 'week' })).toThrow(/--by is day/);
      expect(() => usageQuery({ days: '7', from: '2026-12-01' })).toThrow(
        /not both/,
      );
      expect(() => usageQuery({ days: '0' })).toThrow(/--days/);
      expect(() => usageQuery({ tag: 'school' })).toThrow(/key=value/);
      expect(() => usageQuery({ from: 'yesterday-ish' })).toThrow(/--from/);
      expect(() => usageQuery({ csv: true, json: true })).toThrow(/not both/);
      expect(usageQuery({ by: 'tag:school', fillDays: true }).query).toEqual(
        expect.objectContaining({ groupByTag: 'school', fillDays: true }),
      );
    });

    it('sends agent id (by name), subject, tag, days and fillDays', async () => {
      await usage({
        project: PROJECT,
        agent: 'tutor',
        subject: 'u1',
        tag: 'school=sofia-12',
        days: '7',
        fillDays: true,
        by: 'agent',
      });
      expect(call('projectAgentUsage')?.variables).toEqual(
        expect.objectContaining({
          projectId: PROJECT,
          agentId: A1,
          subject: 'u1',
          tag: 'school=sofia-12',
          days: 7,
          fillDays: true,
        }),
      );
      expect(call('projectAgentUsage')?.query).toMatch(
        /agents \{ agentId name modelName/,
      );
      expect(ui.summary).toHaveBeenCalled();
      const rows = (ui.table as jest.Mock).mock.calls[0][0];
      expect(rows[0]).toMatchObject({
        agent: 'Tutor',
        model: 'm/flash',
        cost: '€1.50',
      });
    });

    it('--csv prints the server CSV raw with the --by group', async () => {
      await usage({
        project: PROJECT,
        csv: true,
        by: 'day',
        from: '2026-12-01',
      });
      expect(call('projectAgentUsageCsv')?.variables).toMatchObject({
        groupBy: 'day',
        from: '2026-12-01',
      });
      expect(call('projectAgentUsage')).toBeUndefined();
      expect(printed).toEqual(['group,costAmount\nm/flash,1.5']);
      expect(ui.summary).not.toHaveBeenCalled();
    });

    it('--by conversation lists conversations of the report period', async () => {
      await usage({ project: PROJECT, by: 'conversation', limit: '10' });
      expect(call('projectAgentConversationUsage')?.variables).toMatchObject({
        projectId: PROJECT,
        from: '2026-12-01',
        to: '2026-12-15',
        limit: 10,
      });
      const rows = (ui.table as jest.Mock).mock.calls[0][0];
      expect(rows[0]).toMatchObject({ conversation: 'conv1', cost: '€0.02' });
    });

    it('--json prints the report; rows for every --by', async () => {
      await usage({ project: PROJECT, json: true });
      expect(JSON.parse(printed[0]).currency).toBe('EUR');
      expect(usageRows(report, 'model')[0].model).toBe('m/flash');
      expect(usageRows(report, 'day')[0].day).toBe('2026-12-01');
      expect(usageRows(report, 'subject')[0].subject).toBe('u1');
      expect(usageRows(report, 'tag:school')[0].school).toBe('sofia-12');
    });
  });

  it('money uses the currency; tags are key=value', () => {
    expect(money(12.5, 'EUR')).toBe('€12.50');
    expect(money(0.0123, 'USD')).toBe('$0.0123');
    expect(money(1, null)).toBe('1.0000');
    expect(parseTag('school=a=b')).toEqual(['school', 'a=b']);
    expect(() => parseTag('1x=a')).toThrow();
  });

  describe('agent:budget:*', () => {
    it('one target, amounts or none', () => {
      expect(() => budgetInput({ daily: '1' })).toThrow(/exactly one/);
      expect(() =>
        budgetInput({ default: true, subject: 'u', daily: '1' }),
      ).toThrow(/exactly one/);
      expect(() => budgetInput({ default: true })).toThrow(/--daily/);
      expect(() => budgetInput({ default: true, daily: '-1' })).toThrow(
        /amount/,
      );
      expect(
        budgetInput({ default: true, daily: '2', monthly: 'none' }),
      ).toEqual({ scope: 'default', daily: 2, monthly: null });
      expect(budgetInput({ tag: 'school=s12', monthly: '50' })).toEqual({
        scope: 'tag',
        tagKey: 'school',
        tagValue: 's12',
        daily: undefined,
        monthly: 50,
      });
    });

    it('set sends the input, delete the id', async () => {
      await setBudget({ project: PROJECT, subject: 'u1', daily: '0.5' });
      expect(call('setAgentBudget')?.variables).toEqual({
        projectId: PROJECT,
        budget: { scope: 'subject', subject: 'u1', daily: 0.5 },
      });
      await deleteBudget('bud', { project: PROJECT });
      expect(call('deleteAgentBudget')?.variables).toEqual({
        projectId: PROJECT,
        id: 'bud',
      });
    });
  });

  describe('agent:webhook:*', () => {
    it('create validates url and events, resolves agents, prints the secret once', async () => {
      expect(() => createWebhook({ event: ['answer.finished'] })).toThrow(
        /--url/,
      );
      expect(() =>
        createWebhook({ url: 'http://x.com', event: ['answer.finished'] }),
      ).toThrow(/https/);
      expect(() => createWebhook({ url: 'https://x.com' })).toThrow(/--event/);
      expect(() =>
        createWebhook({ url: 'https://x.com', event: ['answer.done'] }),
      ).toThrow(/Unknown event/);
      await createWebhook({
        project: PROJECT,
        url: 'https://hooks.example.com/lf',
        event: ['answer.finished', 'budget.reached'],
        agent: ['Grader'],
        includeText: true,
      });
      expect(call('createAgentWebhook')?.variables).toEqual({
        projectId: PROJECT,
        webhook: {
          name: 'hooks.example.com',
          url: 'https://hooks.example.com/lf',
          events: ['answer.finished', 'budget.reached'],
          agentIds: [A2],
          includeText: true,
          active: true,
        },
      });
      expect(printed.filter((p) => p === 'whsec_once')).toHaveLength(1);
      expect(ui.warn).toHaveBeenCalledWith(
        expect.stringMatching(/only ONCE/),
        'agent-webhook',
      );
    });

    it('update sends only the given fields; nothing = refused', async () => {
      expect(() => updateWebhook('wh1', {})).toThrow(/Nothing to change/);
      await updateWebhook('wh1', { project: PROJECT, active: false });
      expect(call('updateAgentWebhook')?.variables).toEqual({
        projectId: PROJECT,
        id: 'wh1',
        webhook: { active: false },
      });
      expect(call('listProjectAgents')).toBeUndefined();
    });

    it('rotate prints the new secret; deliveries + redeliver', async () => {
      await rotateWebhook('wh1', { project: PROJECT });
      expect(call('rotateAgentWebhookSecret')?.variables).toEqual({
        projectId: PROJECT,
        id: 'wh1',
      });
      expect(printed).toContain('whsec_once');
      await listDeliveries('wh1', { project: PROJECT, limit: '5' });
      expect(call('agentWebhookDeliveries')?.variables).toEqual({
        projectId: PROJECT,
        webhookId: 'wh1',
        limit: 5,
        after: undefined,
      });
      expect(() => listDeliveries(undefined, { limit: '500' })).toThrow(
        /--limit/,
      );
      await redeliver('d1', { project: PROJECT });
      expect(call('redeliverAgentWebhook')?.variables).toEqual({
        projectId: PROJECT,
        deliveryId: 'd1',
      });
    });
  });

  describe('agent:versions / restore / experiment', () => {
    it('versions by agent type; --show prints one version', async () => {
      await listVersions('GRADER', { project: PROJECT, show: '1' });
      expect(call('projectAgentInstructionVersions')?.variables).toEqual({
        agentId: A2,
      });
      expect(printed).toEqual(['old text']);
      await expect(
        listVersions('Grader', { project: PROJECT, show: '9' }),
      ).rejects.toThrow(/No version 9/);
    });

    it('restore sends version + note; a bad version refused', async () => {
      expect(() => restore('Tutor', 'x', {})).toThrow(/whole number/);
      await restore('Tutor', '1', { project: PROJECT, note: 'rollback' });
      expect(call('restoreProjectAgentInstructions')?.variables).toEqual({
        agentId: A1,
        version: 1,
        note: 'rollback',
      });
    });

    it('experiment: --version-b + --split, or --stop alone', async () => {
      expect(() => experimentArgs({})).toThrow(/--version-b/);
      expect(() => experimentArgs({ versionB: '1' })).toThrow(/--split/);
      expect(() => experimentArgs({ versionB: '1', split: '100' })).toThrow(
        /1 to 99/,
      );
      expect(() => experimentArgs({ stop: true, split: '5' })).toThrow(/alone/);
      await experiment('Tutor', {
        project: PROJECT,
        versionB: '1',
        split: '20',
      });
      expect(call('setProjectAgentExperiment')?.variables).toEqual({
        agentId: A1,
        active: true,
        versionB: 1,
        split: 20,
      });
      calls = [];
      await experiment('Tutor', { project: PROJECT, stop: true });
      expect(call('setProjectAgentExperiment')?.variables).toEqual({
        agentId: A1,
        active: false,
        versionB: undefined,
        split: undefined,
      });
    });

    it('results: per-arm cost per answer and satisfaction in the currency', async () => {
      await experimentResults('Tutor', { project: PROJECT, days: '14' });
      expect(call('projectAgentExperiment')?.variables).toEqual({
        agentId: A1,
        days: 14,
      });
      const rows = (ui.table as jest.Mock).mock.calls[0][0];
      expect(rows).toEqual([
        expect.objectContaining({
          arm: 'A',
          version: '2',
          'cost/answer': '€0.01',
          satisfaction: '75% (3 up, 1 down)',
        }),
        expect.objectContaining({ arm: 'B', satisfaction: 'no ratings' }),
      ]);
      expect(
        armRows({ arms: [{ version: 1, costPerAnswer: 1 }] }, null)[0],
      ).toMatchObject({ 'cost/answer': '1.0000' });
    });
  });

  describe('agent:update (plan 67 B flags)', () => {
    it('--fallback-model goes to the agent, live answer + session models to embed', async () => {
      await update('Tutor', {
        project: PROJECT,
        fallbackModel: 'm/backup',
        liveAnswer: false,
        sessionModel: ['m/a', 'm/b'],
      });
      expect(call('updateProjectAgent')?.variables).toEqual({
        id: A1,
        payload: { fallbackModelName: 'm/backup' },
      });
      expect(call('updateAgentEmbed')?.variables).toEqual({
        agentId: A1,
        embed: { liveAnswer: false, sessionModels: ['m/a', 'm/b'] },
      });
    });

    it('embed-only change skips updateProjectAgent; none clears', async () => {
      await update('Tutor', {
        project: PROJECT,
        sessionModel: ['none'],
      });
      expect(call('updateProjectAgent')).toBeUndefined();
      expect(call('updateAgentEmbed')?.variables.embed).toEqual({
        sessionModels: [],
      });
      calls = [];
      await update('Tutor', { project: PROJECT, fallbackModel: 'none' });
      expect(call('updateProjectAgent')?.variables.payload).toEqual({
        fallbackModelName: null,
      });
      expect(call('updateAgentEmbed')).toBeUndefined();
    });
  });
});
