import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { of } from 'rxjs';

import {
  envAppend,
  envNames,
  freePath,
  init,
  initKeyName,
} from '../src/commands/agent/init';
import {
  browserSnippet,
  sampleFiles,
} from '../src/commands/agent/init-templates';
import { GraphqlClienAPI } from '../src/services/gql-client';
import { ui } from '../src/services/ui';

const PROJECT = 'a'.repeat(24);
const A1 = 'b'.repeat(24);
const A2 = 'c'.repeat(24);

/* plan 67 J - gcli agent:init writes .env, .gitignore and sample routes */
describe('gcli agent:init', () => {
  let dir: string;
  let calls: { query: string; variables: Record<string, unknown> }[];
  let agents: { id: string; name: string; type: string }[];
  let printed: string[];

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'gcli-agent-init-'));
    calls = [];
    printed = [];
    agents = [{ id: A1, name: 'Tutor', type: 'TUTOR' }];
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
      if (query.includes('createToken'))
        return of({
          createToken: {
            id: 'k1',
            name: variables.name,
            kind: 'api',
            token: 'lfk_TEST_PLACEHOLDER',
          },
        });
      return of({});
    }) as never);
    for (const m of ['success', 'warn', 'info', 'header'] as const) {
      jest.spyOn(ui, m).mockImplementation(() => undefined as never);
    }
    jest.spyOn(ui, 'print').mockImplementation(((t: string) => {
      printed.push(t);
    }) as never);
    jest.spyOn(ui, 'confirm').mockReturnValue(of(true));
  });
  afterEach(() => {
    jest.restoreAllMocks();
    rmSync(dir, { recursive: true, force: true });
  });

  const keyCall = () => calls.find((c) => c.query.includes('createToken('));
  const read = (rel: string) => readFileSync(join(dir, rel), 'utf8');

  it('creates a limited API key, appends .env, git-ignores it, writes the node sample', async () => {
    await init({ project: PROJECT, dir, yes: true });
    expect(keyCall()?.variables).toEqual({
      projectId: PROJECT,
      name: expect.stringMatching(
        /^Tutor server \(agent:init \d{4}-\d{2}-\d{2} \d{2}:\d{2}\)$/,
      ),
      scopes: ['agents:session', 'usage:read'],
      lambdas: [],
      agents: [A1],
    });
    expect(calls.some((c) => c.query.includes('createAgentKey'))).toBe(false);
    expect(read('.env')).toBe(
      `# Lambforge agent (gcli agent:init)\nLAMBFORGE_API_KEY=lfk_TEST_PLACEHOLDER\nLAMBFORGE_AGENT=${A1}\n`,
    );
    expect(read('.gitignore')).toBe('.env\n');
    expect(ui.confirm).not.toHaveBeenCalled();
    const sample = read('lambforge-agent.mjs');
    expect(sample).toContain("import { Lambforge } from '@lambforge/sdk'");
    expect(sample).toContain(
      'new Lambforge({ apiKey: process.env.LAMBFORGE_API_KEY })',
    );
    expect(sample).toContain('/api/agent-session');
    expect(sample).toContain('lambforge().agents.sessions.create(');
    expect(sample).toContain('lambforge().ai.usage(');
    expect(printed.join('\n')).toContain(
      '<lambforge-agent-chat token-url="/api/agent-session" agent="Tutor">',
    );
    expect(printed.join('\n')).toContain(
      '<lambforge-agent-usage usage-url="/api/agent-usage">',
    );
  });

  it('keeps an existing LAMBFORGE_API_KEY (no new key) and other values; files are never overwritten', async () => {
    writeFileSync(join(dir, '.env'), 'PORT=3000\nLAMBFORGE_API_KEY=lfk_old');
    writeFileSync(join(dir, '.gitignore'), 'node_modules\n.env\n');
    writeFileSync(join(dir, 'lambforge-agent.routes.mjs'), 'mine');
    await init({ project: PROJECT, dir, framework: 'express' });
    expect(keyCall()).toBeUndefined();
    expect(read('.env')).toBe(
      `PORT=3000\nLAMBFORGE_API_KEY=lfk_old\n\n# Lambforge agent (gcli agent:init)\nLAMBFORGE_AGENT=${A1}\n`,
    );
    expect(read('.gitignore')).toBe('node_modules\n.env\n');
    expect(ui.confirm).not.toHaveBeenCalled();
    expect(read('lambforge-agent.routes.mjs')).toBe('mine');
    expect(read('lambforge-agent.routes.lambforge.mjs')).toContain(
      "import { Router } from 'express'",
    );
  });

  it('--new-key with a key in .env: prints the new key, does not overwrite', async () => {
    writeFileSync(join(dir, '.env'), 'LAMBFORGE_API_KEY=lfk_old\n');
    await init({ project: PROJECT, dir, newKey: true, yes: true });
    expect(keyCall()).toBeDefined();
    expect(read('.env')).not.toContain('lfk_TEST_PLACEHOLDER');
    expect(read('.env')).toContain('LAMBFORGE_API_KEY=lfk_old');
    expect(printed).toContain('lfk_TEST_PLACEHOLDER');
  });

  it('an old LAMBFORGE_KEY (secret agent key): a new API key + a hint to revoke the old one', async () => {
    writeFileSync(join(dir, '.env'), 'LAMBFORGE_KEY=lfk_old\n');
    await init({ project: PROJECT, dir, yes: true });
    expect(keyCall()).toBeDefined();
    expect(read('.env')).toContain('LAMBFORGE_API_KEY=lfk_TEST_PLACEHOLDER');
    expect(read('.env')).toContain('LAMBFORGE_KEY=lfk_old');
    expect(ui.warn).toHaveBeenCalledWith(
      expect.stringMatching(
        /LAMBFORGE_KEY \(an old secret agent key\).*agent:key:revoke/,
      ),
      'agent-init',
    );
  });

  it('asks before touching .gitignore; a "no" keeps it as it is', async () => {
    (ui.confirm as jest.Mock).mockReturnValue(of(false));
    writeFileSync(join(dir, '.gitignore'), 'dist');
    await init({ project: PROJECT, dir });
    expect(ui.confirm).toHaveBeenCalled();
    expect(read('.gitignore')).toBe('dist');
    expect(ui.warn).toHaveBeenCalledWith(
      expect.stringMatching(/NOT git-ignored/),
      'agent-init',
    );
  });

  it('next: route handlers under src/app, TypeScript with a tsconfig', async () => {
    mkdirSync(join(dir, 'src', 'app'), { recursive: true });
    writeFileSync(join(dir, 'tsconfig.json'), '{}');
    await init({ project: PROJECT, dir, framework: 'next', yes: true });
    const session = read('src/app/api/agent-session/route.ts');
    expect(session).toContain('export async function GET(request: Request)');
    expect(session).toContain('export const POST = GET;');
    expect(session).toContain('agents: [AGENT]');
    expect(read('src/app/api/agent-usage/route.ts')).toContain(
      'ai.usage({ agentId: AGENT, days })',
    );
  });

  it('needs --agent when the project has several; refuses bad flags first', async () => {
    agents = [
      { id: A1, name: 'Tutor', type: 'TUTOR' },
      { id: A2, name: 'Grader', type: 'GRADER' },
    ];
    await expect(init({ project: PROJECT, dir, yes: true })).rejects.toThrow(
      /pick one with --agent: Tutor \(TUTOR\), Grader \(GRADER\)/,
    );
    expect(keyCall()).toBeUndefined();
    await init({ project: PROJECT, dir, agent: 'grader', yes: true });
    expect(keyCall()?.variables.agents).toEqual([A2]);
    expect(() => init({ dir, framework: 'rails' })).toThrow(/--framework/);
    expect(() => init({ dir: join(dir, 'nope') })).toThrow(/does not exist/);
  });

  it('helpers: env names, append, free paths, templates', () => {
    expect([...envNames('A=1\n# B=2\nexport C=3\n D = 4')]).toEqual([
      'A',
      'C',
      'D',
    ]);
    expect(envAppend('A=1', [['A', '2']])).toEqual({
      text: '',
      added: [],
      kept: ['A'],
    });
    expect(freePath('/x', 'a.ts', () => false)).toBe('a.ts');
    expect(freePath('/x', 'a.ts', (p) => p === '/x/a.ts')).toBe(
      'a.lambforge.ts',
    );
    expect(freePath('/x', 'a.ts', () => true)).toBeNull();
    for (const fw of ['express', 'fastify', 'node', 'next'] as const) {
      for (const f of sampleFiles(fw, { typescript: false, srcApp: false })) {
        expect(f.content).not.toMatch(/\$\{|undefined\(/);
        expect(f.content).toContain('process.env.LAMBFORGE_API_KEY');
        expect(f.content).not.toContain('@lambforge/agents');
      }
    }
    expect(
      sampleFiles('next', { typescript: false, srcApp: false })[0].path,
    ).toBe('app/api/agent-session/route.js');
    expect(browserSnippet('A "b"')).toContain('agent="A &quot;b&quot;"');
    expect(initKeyName('Tutor', new Date('2026-12-16T09:05:30Z'))).toBe(
      'Tutor server (agent:init 2026-12-16 09:05)',
    );
    expect(existsSync(dir)).toBe(true);
  });
});
