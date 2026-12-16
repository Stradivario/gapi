import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { of } from 'rxjs';

import {
  bill,
  billCsv,
  billItemRows,
  billSectionRows,
  billSummary,
  checkMonth,
  cost,
  costQuery,
  csvQuery,
  dailyRows,
  includedRows,
  invoices,
  monthlyRows,
} from '../src/commands/billing/billing';
import {
  ALL_DEPLOY_SCOPES,
  createToken,
  listTokens,
  revokeToken,
  tokenKind,
  tokenRow,
  tokenScopes,
  updatedScopes,
  updateToken,
} from '../src/commands/token/tokens';
import { GraphqlClienAPI } from '../src/services/gql-client';
import { inlineArgs, ProjectBill } from '../src/services/platform-api';
import { ui } from '../src/services/ui';

const PROJECT = 'a'.repeat(24);
const A1 = 'b'.repeat(24);
const T1 = 'c'.repeat(24);
/** a placeholder, never a real key */
const FAKE_KEY = 'lfk_TEST_PLACEHOLDER';

const theBill: ProjectBill = {
  currency: 'EUR',
  periodStart: '2026-12-01',
  periodEnd: '2026-12-31',
  plan: {
    tierKey: 'pro',
    name: 'Pro',
    monthlyFee: 29,
    addons: [{ key: 'ha', name: 'High availability', amount: 10 }],
  },
  sections: [
    {
      kind: 'plan',
      amount: 39,
      rows: [{ product: 'plan', name: 'Pro', quantity: 1, amount: 39 }],
    },
    {
      kind: 'ai',
      amount: 13,
      rows: [
        {
          product: 'ai-tokens',
          name: 'Tutor',
          quantity: 1000,
          unit: 'tokens',
          unitPrice: 0.013,
          amount: 13,
        },
      ],
    },
  ],
  included: [{ resource: 'cpu', included: 2000, used: 1500, unit: 'mCPU' }],
  markupAmount: 0,
  creditsAmount: 5,
  taxAmount: 0,
  monthToDate: 52,
  forecast: 104,
  spendLimit: 200,
  usedPercent: 26,
  paused: false,
};

describe('gcli token:* and project:bill|cost|invoices (plan 68)', () => {
  let calls: { query: string; variables: Record<string, unknown> }[];
  let printed: string[];
  let tables: unknown[];
  beforeEach(() => {
    calls = [];
    printed = [];
    tables = [];
    jest.spyOn(GraphqlClienAPI, 'query').mockImplementation((({
      query,
      variables,
    }: {
      query: string;
      variables: Record<string, unknown>;
    }) => {
      calls.push({ query, variables });
      const has = (name: string) => query.includes(`${name}(`);
      if (has('listProjectAgents'))
        return of({
          listProjectAgents: [{ id: A1, name: 'Tutor', type: 'TUTOR' }],
        });
      if (has('createToken'))
        return of({
          createToken: {
            id: T1,
            name: variables.name,
            kind: 'api',
            keyPrefix: 'lfk_TEST',
            scopes: variables.scopes,
            agents: variables.agents ?? [],
            token: FAKE_KEY,
          },
        });
      if (has('listTokens'))
        return of({
          listTokens: [
            {
              id: T1,
              name: 'billing',
              kind: 'api',
              keyPrefix: 'lfk_TEST',
              scopes: ['billing:read'],
              agents: [],
              legacy: false,
            },
            { id: 'd'.repeat(24), name: 'old-ci', legacy: true, scopes: [] },
          ],
        });
      if (has('updateToken'))
        return of({
          updateToken: {
            id: variables.id,
            name: variables.name ?? 'billing',
            kind: 'api',
            scopes: variables.scopes ?? ['billing:read'],
            agents: variables.agents ?? [],
          },
        });
      if (has('revokeToken'))
        return of({ revokeToken: { id: T1, name: 'billing' } });
      if (has('projectBillCsv'))
        return of({ projectBillCsv: 'day,total\r\n2026-12-01,1.50\r\n' });
      if (has('projectBill')) return of({ projectBill: theBill });
      if (has('projectCostDaily'))
        return of({
          projectCostDaily: [
            {
              date: '2026-12-01',
              total: 2,
              sections: [
                { kind: 'plan', amount: 1.5 },
                { kind: 'ai', amount: 0.5 },
              ],
            },
            {
              date: '2026-12-02',
              total: 1,
              sections: [{ kind: 'plan', amount: 1 }],
            },
          ],
        });
      if (has('projectCostMonthly'))
        return of({
          projectCostMonthly: [
            {
              month: '2026-11',
              total: 50,
              invoiceStatus: 'paid',
              sections: [{ kind: 'plan', amount: 50 }],
            },
          ],
        });
      if (has('projectInvoices'))
        return of({
          projectInvoices: {
            items: [
              {
                id: 'inv1',
                number: 'LF-0001',
                periodStart: '2026-11-01T00:00:00.000Z',
                periodEnd: '2026-11-30T23:59:59.000Z',
                status: 'paid',
                total: 50,
                currency: 'EUR',
                pdfUrl: 'https://example.invalid/inv1.pdf',
              },
            ],
            nextCursor: 'cursor-2',
          },
        });
      return of({});
    }) as never);
    for (const m of ['success', 'warn', 'info', 'summary'] as const) {
      jest.spyOn(ui, m).mockImplementation(() => undefined as never);
    }
    jest.spyOn(ui, 'table').mockImplementation(((t: unknown) => {
      tables.push(t);
    }) as never);
    jest.spyOn(ui, 'print').mockImplementation(((t: string) => {
      printed.push(t);
    }) as never);
  });
  afterEach(() => jest.restoreAllMocks());

  const call = (name: string) =>
    calls.find((c) => c.query.includes(`${name}(`));

  describe('token:create', () => {
    it('needs scopes - the message lists the groups and --all-deploy', () => {
      expect(() => tokenScopes({})).toThrow(/--scope .*--all-deploy/);
      expect(() => tokenScopes({})).toThrow(/Billing: billing:read/);
      expect(() => createToken('x', { project: PROJECT })).toThrow(
        /needs --scope/,
      );
    });

    it('--all-deploy is the old deploy rights, merged with --scope', () => {
      expect(tokenScopes({ allDeploy: true, scope: ['billing:read'] })).toEqual(
        [...ALL_DEPLOY_SCOPES, 'billing:read'],
      );
      expect(ALL_DEPLOY_SCOPES).not.toContain('lambda:delete');
    });

    it('sends scopes and agent ids (names resolved), prints the key once', async () => {
      await createToken('billing', {
        project: PROJECT,
        scope: ['billing:read', 'usage:read'],
        agent: ['tutor'],
      });
      const c = call('createToken')!;
      expect(c.variables).toEqual(
        expect.objectContaining({
          projectId: PROJECT,
          name: 'billing',
          scopes: ['billing:read', 'usage:read'],
          agents: [A1],
        }),
      );
      expect(c.query).toContain('agents: $agents');
      expect(printed).toEqual([FAKE_KEY]);
      expect(ui.warn).toHaveBeenCalledWith(
        expect.stringMatching(/shown only once/),
        'token',
      );
    });

    it('ids need no agent lookup; no --agent sends no agents argument', async () => {
      await createToken('a', {
        project: PROJECT,
        scope: ['agents:session'],
        agent: [A1],
      });
      expect(call('listProjectAgents')).toBeUndefined();
      calls = [];
      await createToken('b', { project: PROJECT, scope: ['billing:read'] });
      expect(call('createToken')!.query).not.toContain('$agents');
    });

    it('an unknown scope is a warning and is still sent', async () => {
      await createToken('x', { project: PROJECT, scope: ['future:thing'] });
      expect(ui.warn).toHaveBeenCalledWith(
        expect.stringMatching(/future:thing is not known/),
        'token',
      );
      expect(call('createToken')!.variables.scopes).toEqual(['future:thing']);
    });

    it('--json prints the created record', async () => {
      await createToken('x', {
        project: PROJECT,
        scope: ['billing:read'],
        json: true,
      });
      expect(JSON.parse(printed[0])).toEqual(
        expect.objectContaining({ id: T1, kind: 'api' }),
      );
    });
  });

  describe('token:list / revoke', () => {
    it('shows the kind: api key (lfk_) vs legacy token', async () => {
      await listTokens({ project: PROJECT });
      const rows = tables[0] as Record<string, string>[];
      expect(rows.map((r) => r.kind)).toEqual([
        'api key (lfk_)',
        'legacy token (fixed rights)',
      ]);
      expect(rows[0].key).toBe('lfk_TEST...');
      expect(ui.info).toHaveBeenCalledWith(
        expect.stringMatching(/1 legacy JWT token/),
        'token',
      );
    });

    it('row helpers', () => {
      expect(tokenKind({ id: '1', scopes: ['lambda:read'] })).toBe(
        'legacy token (scoped)',
      );
      expect(
        tokenRow({ id: '1', kind: 'api', revokedAt: '2026-12-01' }).status,
      ).toBe('revoked');
      expect(tokenRow({ id: '1', kind: 'api', blacklisted: true }).status).toBe(
        'paused',
      );
    });

    it('revoke sends id + project', async () => {
      await revokeToken(T1, { project: PROJECT });
      expect(call('revokeToken')!.variables).toEqual({
        id: T1,
        projectId: PROJECT,
      });
    });
  });

  describe('token:update (same key, new rights)', () => {
    it('--add-scope / --remove-scope edit the current list; --scope replaces', () => {
      expect(
        updatedScopes(['agents:session', 'usage:read'], {
          addScope: ['billing:read'],
          removeScope: ['usage:read'],
        }),
      ).toEqual(['agents:session', 'billing:read']);
      expect(updatedScopes(['a'], { scope: ['b', 'b'] })).toEqual(['b']);
      expect(updatedScopes(['a'], {})).toBeUndefined();
      expect(() =>
        updatedScopes(['a'], { scope: ['b'], addScope: ['c'] }),
      ).toThrow('not both');
    });

    it('finds the key by name, sends only what changes', async () => {
      await updateToken('billing', {
        project: PROJECT,
        addScope: ['usage:read'],
      });
      expect(call('updateToken')!.variables).toEqual({
        projectId: PROJECT,
        id: T1,
        scopes: ['billing:read', 'usage:read'],
      });
      expect(ui.success).toHaveBeenCalledWith(
        expect.stringMatching(/same key/),
        'token',
      );
    });

    it('--all-lambdas / --all-agents clear the limits; agent names resolve', async () => {
      await updateToken(T1, {
        project: PROJECT,
        allLambdas: true,
        agent: ['tutor'],
      });
      expect(call('updateToken')!.variables).toEqual({
        projectId: PROJECT,
        id: T1,
        lambdas: [],
        agents: [A1],
      });
      calls = [];
      await updateToken(T1, { project: PROJECT, allAgents: true });
      expect(call('updateToken')!.variables).toEqual({
        projectId: PROJECT,
        id: T1,
        agents: [],
      });
    });

    it('refuses an unknown key, nothing to change and conflicting flags', async () => {
      await expect(
        updateToken('nope', { project: PROJECT, addScope: ['x'] }),
      ).rejects.toThrow('no API key "nope"');
      await expect(updateToken(T1, { project: PROJECT })).rejects.toThrow(
        'nothing to change',
      );
      expect(() =>
        updateToken(T1, { project: PROJECT, lambda: ['a'], allLambdas: true }),
      ).toThrow('not both');
      expect(call('updateToken')).toBeUndefined();
    });
  });

  describe('project:bill', () => {
    it('validates --month', () => {
      expect(() => checkMonth('2026-13')).toThrow(/YYYY-MM/);
      expect(() => checkMonth('12-2026')).toThrow(/YYYY-MM/);
      expect(checkMonth('2026-11')).toBe('2026-11');
      expect(() => bill({ project: PROJECT, month: 'nov' })).toThrow(/YYYY-MM/);
    });

    it('asks for the month inline and prints sections + included', async () => {
      await bill({ project: PROJECT, month: '2026-11', rows: true });
      const q = call('projectBill')!.query;
      expect(q).toContain(
        `projectBill(projectId: "${PROJECT}", month: "2026-11")`,
      );
      expect(q).toContain('included { resource included used unit }');
      expect(ui.summary).toHaveBeenCalled();
      expect(tables).toHaveLength(3); // sections, items, included
    });

    it('summary, sections, items and included rows', () => {
      const summary = Object.fromEntries(billSummary(theBill));
      expect(summary['Month to date']).toBe('€52.00');
      expect(summary.Forecast).toBe('€104.00');
      expect(summary['Spend limit']).toBe('€200.00 (26 % used)');
      expect(summary.Plan).toBe(
        'Pro - €29.00 / month + High availability €10.00',
      );
      expect(summary.Credits).toBe('-€5.00');
      expect(summary.Markup).toBeNull();
      expect(summary.Paused).toBeNull();
      expect(billSectionRows(theBill)).toEqual([
        { section: 'plan', amount: '€39.00', share: '75 %', items: '1' },
        { section: 'ai', amount: '€13.00', share: '25 %', items: '1' },
      ]);
      expect(billItemRows(theBill)[1]).toEqual(
        expect.objectContaining({
          section: 'ai',
          name: 'Tutor',
          'unit price': '€0.013',
        }),
      );
      expect(includedRows(theBill)).toEqual([
        {
          resource: 'cpu',
          included: '2,000 mCPU',
          used: '1,500 mCPU',
          'used %': '75 %',
        },
      ]);
    });

    it('--json prints the bill', async () => {
      await bill({ project: PROJECT, json: true });
      expect(JSON.parse(printed[0]).forecast).toBe(104);
      expect(call('projectBill')!.query).not.toContain('month:');
    });
  });

  describe('project:cost', () => {
    it('validates the flags before any request', () => {
      expect(() => costQuery({ daily: true, monthly: true })).toThrow(
        /not both/,
      );
      expect(() => costQuery({ monthly: true, from: '2026-12-01' })).toThrow(
        /go with --daily/,
      );
      expect(() => costQuery({ months: '3' })).toThrow(/with --monthly/);
      expect(() => costQuery({ monthly: true, months: '25' })).toThrow(
        /--months/,
      );
      expect(() => costQuery({ from: 'yesterday' })).toThrow(/--from/);
      expect(() => costQuery({ from: '2026-12-02', to: '2026-12-01' })).toThrow(
        /after/,
      );
      expect(() => costQuery({ from: '2025-01-01', to: '2026-12-01' })).toThrow(
        /400 days/,
      );
    });

    it('--daily sends from/to/fillDays; the currency comes from the bill', async () => {
      await cost({
        project: PROJECT,
        daily: true,
        from: '2026-12-01',
        to: '2026-12-02',
        fillDays: true,
      });
      expect(call('projectCostDaily')!.query).toContain(
        `projectCostDaily(projectId: "${PROJECT}", from: "2026-12-01", to: "2026-12-02", fillDays: true)`,
      );
      expect(call('projectBill')).toBeDefined();
      expect(tables[0]).toEqual([
        { day: '2026-12-01', total: '€2.00', plan: '€1.50', ai: '€0.50' },
        { day: '2026-12-02', total: '€1.00', plan: '€1.00', ai: '' },
      ]);
    });

    it('--monthly sends months', async () => {
      await cost({ project: PROJECT, monthly: true, months: '6' });
      expect(call('projectCostMonthly')!.query).toContain('months: 6');
      expect(call('projectCostDaily')).toBeUndefined();
    });

    it('--json skips the bill request', async () => {
      await cost({ project: PROJECT, json: true });
      expect(call('projectBill')).toBeUndefined();
      expect(JSON.parse(printed[0])).toHaveLength(2);
    });

    it('row helpers', () => {
      expect(
        monthlyRows([{ month: '2026-12', total: 3, sections: [] }], 'EUR'),
      ).toEqual([{ month: '2026-12', total: '€3.00', invoice: 'open' }]);
      expect(dailyRows([], 'EUR')).toEqual([]);
    });
  });

  describe('project:invoices', () => {
    it('lists the page and shows the next cursor', async () => {
      await invoices({ project: PROJECT, limit: '10' });
      expect(call('projectInvoices')!.query).toContain('limit: 10');
      expect((tables[0] as Record<string, string>[])[0]).toEqual(
        expect.objectContaining({
          number: 'LF-0001',
          period: '2026-11-01 - 2026-11-30',
          status: 'paid',
          total: '€50.00',
        }),
      );
      expect(ui.info).toHaveBeenCalledWith(
        expect.stringMatching(/--after cursor-2/),
        'invoices',
      );
    });

    it('validates --limit', () => {
      expect(() => invoices({ limit: '0' })).toThrow(/--limit/);
    });
  });

  describe('project:bill:csv', () => {
    it('validates --group-by', () => {
      expect(() => csvQuery({ groupBy: 'week' })).toThrow(/--group-by/);
      expect(csvQuery({}).groupBy).toBe('day');
    });

    it('prints the CSV as is', async () => {
      await billCsv({ project: PROJECT, groupBy: 'service' });
      expect(call('projectBillCsv')!.query).toContain('groupBy: "service"');
      expect(printed).toEqual(['day,total\r\n2026-12-01,1.50']);
    });

    it('--out writes the file', async () => {
      const dir = mkdtempSync(join(tmpdir(), 'gcli-p68-'));
      const out = join(dir, 'bill.csv');
      await billCsv({ project: PROJECT, out });
      expect(readFileSync(out, 'utf8')).toBe(
        'day,total\r\n2026-12-01,1.50\r\n',
      );
      rmSync(dir, { recursive: true, force: true });
    });
  });

  it('inlineArgs writes only the given values as GraphQL literals', () => {
    expect(inlineArgs({ a: 'x"y', b: 3, c: true, d: undefined, e: null })).toBe(
      'a: "x\\"y", b: 3, c: true',
    );
  });
});
