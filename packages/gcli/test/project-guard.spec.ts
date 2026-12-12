import 'jest';

jest.mock('../src/services/gql-client', () => ({
  GraphqlClienAPI: { getProject: jest.fn() },
}));
jest.mock('../src/commands/lambda/helpers/read-file', () => ({
  readFileAsObservable: jest.fn(),
}));

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { lastValueFrom, of, throwError } from 'rxjs';

import { readFileAsObservable } from '../src/commands/lambda/helpers/read-file';
import { parseProjectId, projectForChange } from '../src/helpers';
import {
  findProjectPin,
  pickProject,
  projectConflict,
  readProjectPin,
  takeForceProjectFlag,
} from '../src/project/project-pin';
import { GraphqlClienAPI } from '../src/services/gql-client';

const LEGENDS = '6a12645b8612c3960bff2e3e';
const ACCOUNTANT = '6b0f131f75228323b4c32baf';

/* repo/lambforge.yaml pins legends; repo/apps/engine has its own yaml
   without a project; elsewhere/ has nothing */
const makeTree = () => {
  const root = mkdtempSync(join(tmpdir(), 'gcli-guard-'));
  const engine = join(root, 'repo', 'apps', 'engine');
  mkdirSync(engine, { recursive: true });
  mkdirSync(join(root, 'elsewhere'));
  writeFileSync(
    join(root, 'repo', 'lambforge.yaml'),
    `project:\n  id: ${LEGENDS}\n  name: legends\n`,
  );
  writeFileSync(
    join(engine, 'lambforge.yaml'),
    'function:\n  name: engine\n  env: nodejs\n',
  );
  return { root, engine, elsewhere: join(root, 'elsewhere') };
};

describe('[project guard] project-pin', () => {
  let tree: ReturnType<typeof makeTree>;
  beforeAll(() => (tree = makeTree()));
  afterAll(() => rmSync(tree.root, { recursive: true, force: true }));

  it('finds the repo-root project from an app folder below it', () => {
    const pin = findProjectPin(tree.engine);
    expect(pin).toMatchObject({ id: LEGENDS, name: 'legends' });
    expect(pin?.file).toBe(join(tree.root, 'repo', 'lambforge.yaml'));
  });

  it('pins nothing outside the repository', () => {
    expect(findProjectPin(tree.elsewhere)).toBeUndefined();
  });

  it('reads a bare `project: <id>` and ignores a file that does not parse', () => {
    expect(readProjectPin('x', () => `project: ${LEGENDS}\n`)).toEqual({
      id: LEGENDS,
      file: 'x',
    });
    expect(readProjectPin('x', () => 'project: [unclosed')).toBeUndefined();
    expect(readProjectPin('x', () => 'function:\n  name: a\n')).toBeUndefined();
  });

  it('picks --project, then the folder, then the global default', () => {
    const pin = { id: LEGENDS, file: 'f' };
    expect(
      pickProject({ flag: ACCOUNTANT, pin, defaultId: ACCOUNTANT }),
    ).toMatchObject({ id: ACCOUNTANT, source: 'flag' });
    expect(pickProject({ pin, defaultId: ACCOUNTANT })).toMatchObject({
      id: LEGENDS,
      source: 'yaml',
    });
    expect(pickProject({ defaultId: ACCOUNTANT })).toMatchObject({
      id: ACCOUNTANT,
      source: 'default',
    });
    expect(pickProject({})).toBeUndefined();
  });

  it('stops a --project that is not the folder project, unless forced', () => {
    const pin = { id: LEGENDS, name: 'legends', file: 'f' };
    const picked = pickProject({ flag: ACCOUNTANT, pin })!;
    expect(projectConflict(picked, {})).toMatch(/belongs to project legends/);
    expect(projectConflict(picked, { force: true })).toBeUndefined();
  });

  it('stops when project.name is not the real name', () => {
    const picked = pickProject({
      pin: { id: LEGENDS, name: 'legends', file: 'f' },
    })!;
    expect(projectConflict(picked, { realName: 'accountant' })).toMatch(
      /says project "legends"/,
    );
    expect(projectConflict(picked, { realName: 'legends' })).toBeUndefined();
  });

  it('takes --force-project out of argv', () => {
    expect(
      takeForceProjectFlag([
        'node',
        'gcli',
        'lambda:create',
        '--force-project',
      ]),
    ).toEqual(['node', 'gcli', 'lambda:create']);
  });
});

describe('[project guard] commands', () => {
  let tree: ReturnType<typeof makeTree>;
  let out: jest.SpyInstance;
  beforeAll(() => (tree = makeTree()));
  afterAll(() => rmSync(tree.root, { recursive: true, force: true }));
  beforeEach(() => {
    out = jest.spyOn(process.stdout, 'write').mockImplementation(() => true);
    // the global `gcli project:use` points at ANOTHER project (2026-12-10)
    (readFileAsObservable as jest.Mock).mockReturnValue(of(ACCOUNTANT));
    (GraphqlClienAPI.getProject as jest.Mock).mockImplementation((id) =>
      of({ id, name: id === LEGENDS ? 'legends' : 'accountant' }),
    );
  });
  afterEach(() => out.mockRestore());

  it('a folder of the repository wins over the global default', async () => {
    expect(await lastValueFrom(parseProjectId(undefined))).toBe(ACCOUNTANT);
    const changed = await lastValueFrom(
      projectForChange(undefined, tree.engine),
    );
    expect(changed).toEqual({ id: LEGENDS, name: 'legends', source: 'yaml' });
  });

  it('refuses --project of another project inside the repository', async () => {
    takeForceProjectFlag(['node', 'gcli', 'lambda:create']);
    await expect(
      lastValueFrom(projectForChange(ACCOUNTANT, tree.engine)),
    ).rejects.toThrow(/belongs to project legends/);
    takeForceProjectFlag(['node', 'gcli', 'lambda:create', '--force-project']);
    expect(
      await lastValueFrom(projectForChange(ACCOUNTANT, tree.engine)),
    ).toMatchObject({ id: ACCOUNTANT, source: 'flag' });
    takeForceProjectFlag([]);
  });

  it('outside a repository the global default still works', async () => {
    const changed = await lastValueFrom(
      projectForChange(undefined, tree.elsewhere),
    );
    expect(changed).toEqual({
      id: ACCOUNTANT,
      name: 'accountant',
      source: 'default',
    });
  });

  it('no project anywhere is an error', async () => {
    (readFileAsObservable as jest.Mock).mockReturnValue(
      throwError(() => new Error('ENOENT')),
    );
    await expect(
      lastValueFrom(projectForChange(undefined, tree.elsewhere)),
    ).rejects.toBe('no-id-provided');
  });
});
