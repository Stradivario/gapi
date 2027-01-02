import 'jest';

jest.mock('../src/services/gql-client', () => ({
  GraphqlClienAPI: { getProject: jest.fn(), query: jest.fn() },
}));
// the global `gcli project:use`: never the real home
jest.mock('../src/commands/lambda/helpers/read-file', () => ({
  readFileAsObservable: jest.fn(),
}));

import { Command } from 'commander';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import { of, throwError } from 'rxjs';

import { readFileAsObservable } from '../src/commands/lambda/helpers/read-file';
import { registerMarketplaceCommands } from '../src/commands/marketplace';
import { appFindings } from '../src/commands/marketplace/app';
import checkCommand from '../src/commands/marketplace/check';
import {
  AppManifest,
  manifestProblem,
} from '../src/commands/marketplace/manifest';
import statusCommand from '../src/commands/marketplace/status';
import submitCommand from '../src/commands/marketplace/submit';
import { discover } from '../src/commands/repo/discover';
import { crossChecks } from '../src/commands/repo/validate';
import { ReportedError } from '../src/helpers';
import { GraphqlClienAPI } from '../src/services/gql-client';
import { AppRelease } from '../src/services/marketplace-api';

const OURS = '6a12645b8612c3960bff2e3e';
const TRIAL = '6b0f131f75228323b4c32baf';

const APP = `
marketplace:
  slug: talk
  version: 1.10.0
  license: { version: '2027-01-02', text: Use it only in Lambforge }
  changelog:
    - { version: 1.10.0, date: 2026-12-31, news: [Notes] }
    - { version: 1.9.0, date: 2026-12-29, news: [It is here] }
  name: Talk
  tagline: Talk to people
  description: Talk to people by link
  logo: https://example.com/talk.png
  tags: [calls]
  setupSteps: [Pick a size]
  access: [Runs in your project]
  sizes:
    - { id: small, name: Small, about: One server }
    - { id: large, name: Large, about: Four servers }
  extras:
    - id: notes
      name: Notes
      about: A summary of a call
      scopes: ['agents:session']
      secret: { AGENT_KEY: '{{agents.key}}', NOTES_AGENT: '{{agent.notes}}' }
    - { id: ask, name: Ask, about: Questions, needs: [notes] }
  agents:
    - { name: notes, from: WRITER, label: 'Talk: notes', extra: notes }
  plugins:
    - name: mongodb-plugin
      label: MongoDB
      storage: 512Mi
      expect: { cpu: 50, memory: 115 }
  lambdas:
    - name: api
      from: api
      label: API
      paths: [/api]
      expect: { cpu: 50, memory: 128 }
      scale: { large: { minScale: 1, maxScale: 4 } }
    - { name: mcp, from: api, label: Tools, graph: api, extra: ask, expect: { cpu: 10, memory: 64 } }
    - name: web
      from: web
      label: Site
      root: true
      expect: { cpu: 10, memory: 32 }
      config: { file: dist/config.json, values: { GRAPH_URL: '{{site}}/api' } }
  secret:
    APP_URL: '{{site}}'
    PUBSUB: { small: memory, large: nats }
  signIn: { path: /sign-in }
`;
const LAMBDAS = {
  'apps/api/lambforge.yaml': 'function:\n  name: api\n',
  'apps/web/lambforge.yaml': 'function:\n  name: web\n',
};

const made: string[] = [];
const repo = (files: Record<string, string>) => {
  const root = mkdtempSync(join(tmpdir(), 'gcli-app-'));
  made.push(root);
  // as in a real repository: its root is where .git is
  mkdirSync(join(root, '.git'));
  for (const [path, body] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), body);
  }
  return root;
};
const unitsOf = (yaml = APP, lambdas: Record<string, string> = LAMBDAS) =>
  discover(repo({ 'lambforge.yaml': yaml, ...lambdas }));
const app = (): AppManifest =>
  unitsOf().find((u) => u.id === '.').own.marketplace;
const problemsOf = (yaml: string, lambdas?: Record<string, string>) => {
  const units = unitsOf(yaml, lambdas);
  return appFindings(
    units.find((u) => u.id === '.').own.marketplace,
    units,
  ).map((f) => `${f.level} ${f.path}: ${f.message}`);
};

const query = GraphqlClienAPI.query as jest.Mock;
let out = '';
beforeEach(() => {
  out = '';
  const keep = (text: unknown) => {
    out += String(text);
    return true;
  };
  jest.spyOn(process.stdout, 'write').mockImplementation(keep as never);
  jest.spyOn(process.stderr, 'write').mockImplementation(keep as never);
  query.mockReset();
  (GraphqlClienAPI.getProject as jest.Mock).mockReturnValue(
    of({ name: 'talk' }),
  );
  (readFileAsObservable as jest.Mock).mockReturnValue(of(OURS));
});
afterEach(() => jest.restoreAllMocks());
afterAll(() =>
  made.forEach((dir) => rmSync(dir, { recursive: true, force: true })),
);

describe('[marketplace] the section in lambforge.yaml', () => {
  it('a whole app has no mistakes, also with CRLF line ends', () => {
    expect(problemsOf(APP)).toEqual([]);
    expect(problemsOf(APP.replace(/\n/g, '\r\n'))).toEqual([]);
  });

  it('names the place of a wrong type, a missing key and a typo', () => {
    expect(
      problemsOf(APP.replace('version: 1.10.0\n', 'version: 1.1\n')),
    ).toContain('error marketplace.version: expected string, got number');
    expect(problemsOf(APP.replace('  name: Talk\n', ''))).toContain(
      'error marketplace: missing `name`',
    );
    expect(problemsOf(APP.replace('needs: [notes]', 'need: [notes]'))).toEqual([
      'warning marketplace.extras[1].need: unknown key - gcli and the platform ignore it',
    ]);
    expect(
      problemsOf(APP.replace("['agents:session']", "['lambda:deploy']")),
    ).toEqual([
      expect.stringContaining('error marketplace.extras[0].scopes[0]: must be'),
    ]);
  });

  it('a lambda it is a copy of has to be in the repository', () => {
    const { 'apps/api/lambforge.yaml': api } = LAMBDAS;
    expect(problemsOf(APP, { 'apps/api/lambforge.yaml': api })).toEqual([
      'error marketplace.lambdas[2].from: no lambforge.yaml here has a lambda "web"',
    ]);
    // a file nobody can read may be the one
    expect(
      problemsOf(APP, {
        ...LAMBDAS,
        'apps/web/lambforge.yaml': 'function: [',
      })[0],
    ).toMatch(/"web" \(could not read .*apps.web.lambforge\.yaml\)/);
    // no lambda here at all: nothing to compare with
    expect(problemsOf(APP, {})).toEqual([]);
  });

  it('gcli validate says when it is not at the root', () => {
    const units = discover(
      repo({ 'apps/talk/lambforge.yaml': APP, ...LAMBDAS }),
    );
    expect(crossChecks(units)).toEqual([
      expect.objectContaining({ unit: 'apps/talk', path: 'marketplace' }),
    ]);
    expect(crossChecks(unitsOf())).toEqual([]);
  });
});

describe('[marketplace] the rules of the server', () => {
  const wrong: [string, (m: AppManifest) => void, RegExp][] = [
    ['slug', (m) => (m.slug = 'Talk!'), /^slug/],
    ['version', (m) => (m.version = '1'), /^version/],
    ['no licence', (m) => delete m.license, /license: the day/],
    ['a licence without words', (m) => (m.license.text = ' '), /its text/],
    [
      'a licence nobody reads',
      (m) => (m.license.text = 'x'.repeat(20_001)),
      /at most 20000/,
    ],
    ['no news', (m) => m.changelog.shift(), /begins with what 1.10.0 brings/],
    ['empty news', (m) => (m.changelog[1].news = []), /number, date and news/],
    [
      'order of the news',
      (m) => m.changelog.push({ ...m.changelog[0], version: '1.9.1' }),
      /newest version first/,
    ],
    ['no size', (m) => (m.sizes = []), /^sizes/],
    ['a name twice', (m) => (m.lambdas[1].name = 'api'), /its own name/],
    ['no root', (m) => (m.lambdas[2].root = false), /exactly one is the root/],
    ['graph', (m) => (m.lambdas[1].graph = 'x'), /`graph` names/],
    ['size of a part', (m) => (m.plugins[0].sizes = ['x']), /names a size/],
    ['extra of a part', (m) => (m.plugins[0].extra = 'x'), /names an extra/],
    ['root in an extra', (m) => (m.lambdas[2].extra = 'ask'), /always there/],
    [
      'two keys',
      (m) => (m.extras[1].secret = { OTHER: '{{agents.key}}' }),
      /one key, not AGENT_KEY and OTHER/,
    ],
    [
      'rights without a key',
      (m) =>
        m.extras.push({ id: 'f', name: 'Files', scopes: ['storage:read'] }),
      /key of "Files"/,
    ],
    ['agent without a key', (m) => (m.agents[0].extra = undefined), /^agents/],
    ['rights', (m) => (m.extras[0].scopes = ['lambda:deploy']), /may do only/],
  ];
  it.each(wrong)('%s', (_, change, message) => {
    const m = app();
    expect(manifestProblem(m)).toBeNull();
    change(m);
    expect(manifestProblem(m)).toMatch(message);
  });
});

describe('[marketplace] gcli marketplace:check', () => {
  it('works from a folder below the root and asks nothing', async () => {
    const root = repo({ 'lambforge.yaml': APP, ...LAMBDAS });
    await checkCommand(join(root, 'apps', 'api'));
    expect(out).toContain('marketplace[talk]: 1.10.0 has no mistakes');
    expect(query).not.toHaveBeenCalled();
    expect(readFileAsObservable).not.toHaveBeenCalled();
  });

  it('stops with every mistake, or when there is no app', async () => {
    const bad = APP.replace('from: web', 'from: site');
    await expect(
      checkCommand(repo({ 'lambforge.yaml': bad, ...LAMBDAS })),
    ).rejects.toBeInstanceOf(ReportedError);
    expect(out).toContain('marketplace.lambdas[2].from: no lambforge.yaml');
    await expect(checkCommand(repo(LAMBDAS))).rejects.toThrow('There is no');
    await expect(
      checkCommand(repo({ 'lambforge.yaml': `project: ${OURS}\n` })),
    ).rejects.toThrow('has no `marketplace:`');
    await expect(
      checkCommand(repo({ 'lambforge.yaml': 'marketplace: [' })),
    ).rejects.toThrow('lambforge.yaml: ');
  });
});

describe('[marketplace] gcli marketplace:submit', () => {
  const sent = {
    id: 'r1',
    app: 'talk',
    name: 'Talk',
    version: '1.10.0',
    state: 'waiting',
    appState: 'listed',
    notes: [],
    trialProjectId: TRIAL,
  };
  const pinned = `project: { id: ${OURS}, name: talk }\n${APP}`;

  it('sends the section as it is, for the project of the folder', async () => {
    query.mockReturnValue(of({ proposeMarketplaceApp: sent }));
    (readFileAsObservable as jest.Mock).mockReturnValue(of(TRIAL));
    const root = repo({ 'lambforge.yaml': pinned, ...LAMBDAS });
    await submitCommand(root, { try: TRIAL });
    expect(query).toHaveBeenCalledTimes(1);
    expect(query.mock.calls[0][0].variables).toEqual({
      projectId: OURS,
      manifest: app(),
      trialProjectId: TRIAL,
    });
    expect(out).toContain('Talk 1.10.0 waits for a person at Lambforge');
    expect(out).toContain(TRIAL);
  });

  it('sends nothing with a mistake, a wrong --try or another project', async () => {
    const root = repo({ 'lambforge.yaml': pinned, ...LAMBDAS });
    await expect(submitCommand(root, { try: 'trial' })).rejects.toThrow(
      '--try is the id of a project, not "trial"',
    );
    await expect(
      submitCommand(root, { try: TRIAL, project: TRIAL }),
    ).rejects.toThrow('belongs to project talk');
    const bad = repo({
      'lambforge.yaml': pinned.replace('slug: talk', 'slug: T'),
    });
    await expect(submitCommand(bad, { try: TRIAL })).rejects.toBeInstanceOf(
      ReportedError,
    );
    expect(query).not.toHaveBeenCalled();
  });

  it('says what the server said', async () => {
    query.mockReturnValue(
      throwError(() => new Error('talk 1.10.0 is already there')),
    );
    const root = repo({ 'lambforge.yaml': pinned, ...LAMBDAS });
    await expect(submitCommand(root, { try: TRIAL })).rejects.toThrow(
      'already there',
    );
  });

  it('has no command for a decision, and says so', () => {
    const program = new Command();
    registerMarketplaceCommands(program);
    const names = program.commands.map((c) => c.name());
    expect(names).toEqual([
      'marketplace:check',
      'marketplace:submit',
      'marketplace:status',
    ]);
    const submit = program.commands[1];
    expect(submit.helpInformation()).toContain('--try <project>');
    expect(submit.description()).toContain('until a person approves it');
  });
});

describe('[marketplace] gcli marketplace:status', () => {
  const row = (
    version: string,
    over: Partial<AppRelease> = {},
  ): AppRelease => ({
    id: version,
    app: 'talk',
    name: 'Talk',
    version,
    state: 'waiting',
    appState: 'listed',
    notes: [],
    trialProjectId: TRIAL,
    createdAt: '2026-12-31T10:20:30.000Z',
    ...over,
  });

  it('a table in our words, JSON in the words of the server', async () => {
    query.mockReturnValue(
      of({
        marketplaceAppReleases: [
          row('1.2.0', { state: 'changes-asked' }),
          row('1.1.0', { state: 'approved' }),
          row('1.0.0', { state: 'replaced' }),
        ],
      }),
    );
    await statusCommand({ project: OURS });
    expect(out).toMatch(
      /talk +1\.2\.0 +changes asked +6b0f\w+ +2026-12-31 10:20/,
    );
    expect(out).toMatch(/1\.1\.0 +for everybody/);
    expect(out).toMatch(/1\.0\.0 +replaced/);
    // nothing was said, so nothing is under the table
    expect(out).not.toContain('===');
    expect(query.mock.calls[0][0].variables).toEqual({ projectId: OURS });
    out = '';
    await statusCommand({ project: OURS, json: true });
    expect(JSON.parse(out)[0]).toMatchObject({
      version: '1.2.0',
      state: 'changes-asked',
    });
  });

  it('what was said about the newest version only', async () => {
    const note = (text: string, over = {}) => ({
      at: '2027-01-02T08:30:00.000Z',
      name: 'Mira Example',
      side: 'lambforge',
      text,
      decision: null,
      ...over,
    });
    query.mockReturnValue(
      of({
        marketplaceAppReleases: [
          row('1.2.0', {
            state: 'changes-asked',
            notes: [
              note('Name the address\nin the text', {
                decision: 'changes-asked',
              }),
              note('Done', { name: null, side: 'publisher' }),
            ],
          }),
          row('1.1.0', { state: 'rejected', notes: [note('An old word')] }),
        ],
      }),
    );
    await statusCommand({ project: OURS });
    expect(out).toContain('=== Talk 1.2.0: changes asked');
    expect(out).toContain(
      'Mira Example (Lambforge) - 2027-01-02 08:30 - changes asked',
    );
    expect(out).toContain('  Name the address\n  in the text');
    expect(out).toContain('publisher - 2027-01-02 08:30');
    expect(out).not.toContain('An old word');
  });
});
