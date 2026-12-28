import { build } from 'esbuild';
import { mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

import { decoratorsPlugin, hasDecorator } from '~/commands/build/decorators';

/** Feature build-decorators: a class keeps the types of its constructor. */
describe('hasDecorator', () => {
  const service = (body: string) =>
    `@Injectable()\nexport class A {\n  constructor(private b: B) {}\n${body}\n}`;

  it.each([
    ['nothing special', service('')],
    ["an empty string ('')", service("  c = x ?? '';\n  d = 'e';")],
    ['an empty string in double quotes', service('  c = "";\n  d = "e";')],
    ['a quote in a comment', `// it's\n${service("  c = '';")}`],
    ['a quote in a regular expression', `const r = /'/;\n${service('')}`],
    ['a template in a template', service("  c = `a${b ? `'${b}` : ''}`;")],
    ['only a decorated member', 'class A {\n  @Input() b = "";\n}'],
    ['only a decorated argument', 'class A { constructor(@Inject(B) b) {} }'],
    [
      'a class inside a function',
      "const f = () => { @X() class A { a = '' } };",
    ],
  ])('sees it: %s', (_name, source) => {
    expect(hasDecorator('a.ts', source)).toBe(true);
  });

  it.each([
    ['a package name', "import { a } from '@gapi/core';\nexport class A {}"],
    ['a comment', '/** @param a */\n// @Injectable()\nexport class A {}'],
    ['a text', 'export const a = "@Injectable() class A {}";'],
    ['no @ at all', 'export class A {}'],
  ])('is not misled by %s', (_name, source) => {
    expect(hasDecorator('a.ts', source)).toBe(false);
  });
});

describe('decoratorsPlugin', () => {
  let dir: string;
  const write = (name: string, text: string) =>
    writeFileSync(join(dir, name), text);
  const bundle = () =>
    build({
      entryPoints: [join(dir, 'main.ts')],
      bundle: true,
      write: false,
      platform: 'node',
      logLevel: 'silent',
      plugins: [decoratorsPlugin(join(dir, 'tsconfig.json'))],
    }).then(({ outputFiles }) => outputFiles[0].text);

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'gcli-decorators-'));
    write(
      'base.json',
      '{ "compilerOptions": { "target": "es2022", "module": "esnext", "experimentalDecorators": true, "emitDecoratorMetadata": true } }',
    );
    write('tsconfig.json', '{ "extends": "./base.json" }');
    write('stores.ts', 'export class Stores {}');
    write(
      'main.ts',
      `import { Stores } from './stores';
const Injectable = () => (_: unknown) => undefined;
@Injectable()
export class History {
  constructor(private stores: Stores) {}
  what = (a?: string) => a ?? '';
}`,
    );
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('writes down what a constructor asks for, with an empty string too', async () => {
    expect(await bundle()).toMatch(/"design:paramtypes", \[.*Stores/);
  });

  it('leaves everything to esbuild when the project wants no metadata', async () => {
    write(
      'tsconfig.json',
      '{ "compilerOptions": { "experimentalDecorators": true } }',
    );
    expect(await bundle()).not.toContain('design:paramtypes');
  });

  it('says so when tsconfig.json can not be read', async () => {
    write('tsconfig.json', '{ "compilerOptions": ');
    await expect(bundle()).rejects.toThrow();
  });
});
