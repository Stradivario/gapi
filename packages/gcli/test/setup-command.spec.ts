import { EventEmitter } from 'node:events';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { of, throwError } from 'rxjs';

const box = mkdtempSync(join(tmpdir(), 'gcli-setup-'));
let home = '';
jest.mock('os', () => ({
  ...(jest.requireActual('os') as object),
  homedir: () => home,
}));

type Answer = [code: number, output: string];
let answers: [RegExp, Answer | (() => Answer)][] = [];
const ran: { line: string; env: NodeJS.ProcessEnv }[] = [];
jest.mock('child_process', () => ({
  spawn: jest.fn((line: string, { env }: { env: NodeJS.ProcessEnv }) => {
    ran.push({ line, env });
    const found = answers.find(([at]) => at.test(line));
    if (!found) throw new Error(`not expected: ${line}`);
    const [, answer] = found;
    const [code, output] = typeof answer === 'function' ? answer() : answer;
    const child = Object.assign(new EventEmitter(), {
      stdout: new EventEmitter(),
      stderr: new EventEmitter(),
      kill: jest.fn(),
    });
    setImmediate(() => {
      child.stdout.emit('data', Buffer.from(output));
      child.emit('close', code);
    });
    return child;
  }),
}));

const me = jest.fn();
jest.mock('~/services/gql-client', () => ({ GraphqlClienAPI: { me } }));
const browserLogin = jest.fn();
jest.mock('~/commands/auth/browser-login', () => ({
  browserLogin$: browserLogin,
}));
const loginWithToken = jest.fn();
jest.mock('~/commands/auth/login', () => ({ loginWithToken$: loginWithToken }));

import { claudeHome } from '~/commands/setup/claude-home';
import { isOlder } from '~/commands/setup/install-gcli';
import setup from '~/commands/setup/setup';
import { ownEnvironment } from '~/commands/setup/shell';

const fetchMock = jest.fn();
global.fetch = fetchMock as never;

const FILES: Record<string, string> = {
  'files.txt': 'platform.md\ncli.md\n',
  'platform.md': '---\nname: lambforge\n---\n',
  'cli.md': '# Lambforge skill: cli\n',
};
const site = (files: Record<string, string>) =>
  fetchMock.mockImplementation(async (url: string) => {
    const text = files[url.split('/skills/')[1]];
    // as the live site: an unknown address answers its page
    return {
      ok: true,
      status: 200,
      text: async () => text ?? '<!doctype html>',
    };
  });

const printed: string[] = [];
const lines = () => ran.map((r) => r.line);
const skill = (dir = join(home, '.claude')) => join(dir, 'skills', 'lambforge');

const NEW_MACHINE: typeof answers = [
  [
    /^gcli --version$/,
    () =>
      lines().some((l) => l.startsWith('npm i -g')) ? [0, '1.9.4'] : [127, ''],
  ],
  [/^npm view/, [0, '1.9.4']],
  [/^npm i -g/, [0, 'added 1 package']],
  [/^claude --version$/, [0, '2.1.358 (Claude Code)']],
  [/^claude mcp/, [0, 'Added']],
];

describe('gcli setup', () => {
  beforeEach(() => {
    home = mkdtempSync(join(box, 'home-'));
    delete process.env.CLAUDE_CONFIG_DIR;
    ran.length = 0;
    printed.length = 0;
    answers = NEW_MACHINE;
    fetchMock.mockReset();
    site(FILES);
    me.mockReset().mockReturnValue(of({ id: 'u', email: 'ana@x.test' }));
    browserLogin
      .mockReset()
      .mockReturnValue(of({ token: 't', issuer: 'https://auth.example' }));
    loginWithToken.mockReset().mockReturnValue(of(undefined));
    const keep = (chunk: unknown) => !!printed.push(String(chunk));
    jest.spyOn(process.stdout, 'write').mockImplementation(keep);
    jest.spyOn(process.stderr, 'write').mockImplementation(keep);
  });
  afterEach(() => jest.restoreAllMocks());

  it('a new machine: gcli, the skill, the MCP server and the sign-in, in this order', async () => {
    me.mockReturnValue(throwError(() => new Error('not signed in')));
    await setup({});
    expect(lines()).toEqual([
      'gcli --version',
      'npm view @gapi/gcli version',
      'npm i -g "@gapi/gcli@1.9.4"',
      'gcli --version',
      'claude --version',
      'claude mcp add --scope user lambforge -- gcli mcp:start',
    ]);
    expect(readdirSync(skill()).sort()).toEqual([
      'SKILL.md',
      'cli.md',
      'platform.md',
    ]);
    expect(readFileSync(join(skill(), 'SKILL.md'), 'utf-8')).toBe(
      FILES['platform.md'],
    );
    expect(loginWithToken).toHaveBeenCalledWith(
      expect.objectContaining({ token: 't', silent: true }),
    );
    expect(printed.join('')).toContain('Lambforge is ready');
  });

  it('a second run changes nothing that is good, and is no error', async () => {
    answers = [[/^gcli --version$/, [0, '1.9.4']], ...NEW_MACHINE];
    writeFileSync(
      join(home, '.claude.json'),
      JSON.stringify({ mcpServers: { lambforge: { command: 'gcli' } } }),
    );
    await setup({});
    expect(lines().some((l) => /npm i|mcp add/.test(l))).toBe(false);
    expect(browserLogin).not.toHaveBeenCalled();
    expect(printed.join('')).toContain('already connected');
  });

  it('an old gcli is updated; one built by hand and one without npm stay', async () => {
    const version = (first: string): typeof answers => [
      [
        /^gcli --version$/,
        () => [0, lines().some((l) => /^npm i/.test(l)) ? '1.9.4' : first],
      ],
      ...NEW_MACHINE,
    ];
    const installs = async (list: typeof answers) => {
      ran.length = 0;
      answers = list;
      await setup({ login: false });
      return lines().filter((l) => /^npm i/.test(l)).length;
    };
    expect(await installs(version('1.9.0'))).toBe(1);
    expect(await installs(version('development'))).toBe(0);
    expect(await installs([[/^npm view/, [1, '']], ...version('1.9.0')])).toBe(
      0,
    );
  });

  it('what fails is named with the way on, the other parts still run, the exit code is 1', async () => {
    answers = [
      [/^npm i -g/, [243, 'npm error code EACCES']],
      [/^claude --version$/, [127, 'not found']],
      ...NEW_MACHINE,
    ];
    await expect(setup({})).rejects.toMatchObject({ code: 1 });
    const text = printed.join('');
    expect(text).toContain('npm i -g @gapi/gcli');
    expect(text).toContain('https://claude.com/claude-code');
    expect(text).toContain('Not finished: gcli, Claude Code');
    expect(text).not.toContain('is ready');
    expect(existsSync(join(skill(), 'SKILL.md'))).toBe(true);
  });

  it('says when the installed gcli is not in PATH', async () => {
    answers = [
      [/^gcli --version$/, [127, '']],
      [/^npm prefix -g$/, [0, '/opt/npm']],
      ...NEW_MACHINE,
    ];
    await expect(setup({ login: false })).rejects.toThrow();
    expect(printed.join('')).toContain('not in your PATH');
  });

  it('the skill: old topics go, the files of the person stay', async () => {
    mkdirSync(skill(), { recursive: true });
    writeFileSync(join(skill(), 'gone.md'), '# Lambforge skill: gone\n');
    writeFileSync(join(skill(), 'mine.md'), 'my notes');
    await setup({ login: false });
    expect(existsSync(join(skill(), 'gone.md'))).toBe(false);
    expect(readFileSync(join(skill(), 'mine.md'), 'utf-8')).toBe('my notes');
  });

  it.each([
    ['a file is missing', { ...FILES, 'cli.md': undefined }],
    [
      'a name leaves the folder',
      { ...FILES, 'files.txt': 'platform.md\n../x.md' },
    ],
  ])('the skill: nothing is written when %s', async (_what, files) => {
    site(files);
    await expect(setup({ login: false })).rejects.toThrow();
    expect(existsSync(skill())).toBe(false);
  });

  it('the skill: a folder that is a link to a repository stays as it is', async () => {
    const repository = mkdtempSync(join(box, 'repo-'));
    mkdirSync(join(home, '.claude', 'skills'), { recursive: true });
    symlinkSync(repository, skill(), 'junction');
    await setup({ login: false });
    expect(readdirSync(repository)).toEqual([]);
  });

  it('--claude-dir: the files, the MCP server and how to start with it', async () => {
    const dir = join(home, 'work claude');
    await setup({ login: false, claudeDir: '~/work claude' });
    expect(existsSync(join(skill(dir), 'SKILL.md'))).toBe(true);
    expect(existsSync(join(home, '.claude'))).toBe(false);
    const add = ran.find((r) => r.line.startsWith('claude mcp add'));
    expect(add.env.CLAUDE_CONFIG_DIR).toBe(dir);
    expect(printed.join('')).toContain(`CLAUDE_CONFIG_DIR="${dir}"`);
  });

  it('each part can be left out', async () => {
    await setup({ gcli: false, skill: false, mcp: false, login: false });
    expect(ran).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(me).not.toHaveBeenCalled();
    expect(existsSync(join(home, '.claude'))).toBe(false);
  });
});

describe('the folder of Claude Code', () => {
  beforeEach(() => {
    home = join(box, 'h');
    delete process.env.CLAUDE_CONFIG_DIR;
  });
  afterAll(() => delete process.env.CLAUDE_CONFIG_DIR);

  it('is ~/.claude, its settings next to it - also when it is named', () => {
    const usual = {
      dir: join(home, '.claude'),
      settings: join(home, '.claude.json'),
      env: {},
      mustBeNamed: false,
    };
    expect(claudeHome()).toEqual(usual);
    expect(claudeHome('~/.claude')).toEqual(usual);
  });

  it('is the one Claude Code uses here, and the flag wins', () => {
    const [mine, other] = [join(box, 'mine'), join(box, 'other')];
    process.env.CLAUDE_CONFIG_DIR = mine;
    expect(claudeHome()).toMatchObject({
      dir: mine,
      settings: join(mine, '.claude.json'),
      mustBeNamed: false,
    });
    expect(claudeHome(other)).toMatchObject({ dir: other, mustBeNamed: true });
  });
});

describe('the environment of the person', () => {
  it('has no gcli that is there only for npx', () => {
    expect(
      ownEnvironment(
        {
          PATH: '/h/.npm/_npx/ab/node_modules/.bin:/usr/bin:/w/node_modules/.bin',
          A: 'b',
        },
        ':',
      ),
    ).toEqual({ PATH: '/usr/bin', A: 'b' });
    expect(
      ownEnvironment(
        { Path: 'C:\\n\\_npx\\ab\\node_modules\\.bin;C:\\npm' },
        ';',
      ),
    ).toEqual({ Path: 'C:\\npm' });
  });
});

it('versions compare by number', () => {
  expect(isOlder('1.9.3', '1.9.10')).toBe(true);
  expect(isOlder('1.10.0', '1.9.10')).toBe(false);
  expect(isOlder('1.9.4', '1.9.4')).toBe(false);
});
