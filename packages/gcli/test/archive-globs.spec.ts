import 'jest';

import * as archiver from 'archiver';
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join } from 'path';

import { archiveGlobs } from '../src/commands/lambda/helpers/archive-globs';

/* What lambda:create|update puts in the upload zip (uploadAsZip). */
describe('[lambda] upload zip contents', () => {
  let dir: string;

  const files = (paths: string[]) =>
    paths.forEach((p) => {
      mkdirSync(dirname(join(dir, p)), { recursive: true });
      writeFileSync(join(dir, p), p);
    });

  /** The files of the zip and their modes there. */
  const modes = (ignore: string[] = [], script?: string) =>
    new Promise<Record<string, number>>((resolve, reject) => {
      const found: Record<string, number> = {};
      const archive = archiver('zip');
      archive.on('entry', (e) => {
        // folders are entries too; compare the files
        if (!e.name.endsWith('/')) found[e.name] = (e.mode ?? 0) & 0o777;
      });
      archive.on('error', reject);
      archive.on('data', () => undefined);
      archive.on('end', () => resolve(found));
      archiveGlobs(ignore, { cwd: dir, script }).forEach(
        ({ pattern, options, data }) => archive.glob(pattern, options, data),
      );
      archive.finalize();
    });

  const zipped = (ignore?: string[]) =>
    modes(ignore).then((found) => Object.keys(found).sort());

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'gcli-zip-'));
    files([
      'index.html',
      'site/.well-known/security.txt',
      '.well-known/assetlinks.json',
      '.env',
      '.npmrc',
      '.git/config',
      '.gcache/old.zip',
      'node_modules/x/.well-known/a.txt',
      'node_modules/x/index.js',
    ]);
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('ships .well-known folders but no other dotfiles', async () => {
    const names = await zipped(['node_modules/**']);
    expect(names).toEqual([
      '.well-known/assetlinks.json',
      'index.html',
      'site/.well-known/security.txt',
    ]);
  });

  it('never takes .well-known from node_modules, even when not ignored', async () => {
    const names = await zipped();
    expect(names).toContain('node_modules/x/index.js');
    expect(names).not.toContain('node_modules/x/.well-known/a.txt');
  });

  it('.gignore still excludes a .well-known folder', async () => {
    const names = await zipped(['node_modules/**', 'site/**']);
    expect(names).toEqual(['.well-known/assetlinks.json', 'index.html']);
  });

  /* Windows has no execute bit: 0644 on the disk is what gcli sees there. */
  it('scripts are executable in the zip, whatever the disk says', async () => {
    files(['build.sh', 'tools/run.sh', 'make']);
    ['build.sh', 'tools/run.sh', 'make', 'index.html'].forEach((p) =>
      chmodSync(join(dir, p), 0o644),
    );
    const found = await modes(['node_modules/**'], '.\\make');
    expect(found).toMatchObject({
      'build.sh': 0o755,
      'tools/run.sh': 0o755,
      make: 0o755,
      'index.html': 0o644,
    });
  });

  it('.gignore still excludes a script', async () => {
    files(['build.sh', 'tools/run.sh']);
    expect(await zipped(['node_modules/**', 'tools/**'])).not.toContain(
      'tools/run.sh',
    );
  });
});
