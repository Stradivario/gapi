import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

import build, { BuildArguments } from '~/commands/build/build';

/** Feature build-decorators: a minified bundle still knows its classes. */
describe('gcli build --minify', () => {
  const home = process.cwd();
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'gcli-minify-'));
    writeFileSync(
      join(dir, 'main.ts'),
      `// a note for us
class HomesService {}
class OtherService { readonly longPrivateName = 1; }
export const names = [HomesService.name, new OtherService().constructor.name];
`,
    );
    process.chdir(dir);
  });
  afterEach(() => {
    process.chdir(home);
    rmSync(dir, { recursive: true, force: true });
  });

  it('shortens the code and keeps the names of classes', async () => {
    await build({
      files: [join(dir, 'main.ts')],
      minify: true,
      outfile: join(dir, 'out.js'),
    } as BuildArguments);
    const text = readFileSync(join(dir, 'out.js'), 'utf8');
    expect(text).not.toContain('a note for us');
    expect(text.trim().split('\n').length).toBeLessThan(5);
    const out = { exports: {} as { names?: string[] } };
    new Function('module', 'exports', text)(out, out.exports);
    expect(out.exports.names).toEqual(['HomesService', 'OtherService']);
  });
});
