import type { Plugin } from 'esbuild';
import { readFileSync } from 'fs';
import * as ts from 'typescript';

/**
 * Decorator metadata in a bundle (feature `build-decorators`).
 *
 * esbuild does not write down the types a constructor asks for
 * (`design:paramtypes`), and dependency injection needs them. A file with a
 * decorator is therefore compiled by TypeScript first; everything else goes
 * straight to esbuild.
 *
 * Whether a file HAS a decorator is TypeScript's own answer. The plugin used
 * before (`@anatine/esbuild-decorators`) stripped comments and strings with
 * regular expressions; an empty string (`''`) made it strip the decorator as
 * well, and the class was bundled without its types, with no warning: it got
 * the wrong objects at run time (2026-12-28).
 */
export const decoratorsPlugin = (tsconfig: string): Plugin => ({
  name: 'gcli-decorators',
  setup(build) {
    const options = compilerOptions(tsconfig);
    if (!options.emitDecoratorMetadata) return;
    build.onLoad({ filter: /\.tsx?$/ }, ({ path }) => {
      const source = readFileSync(path, 'utf8');
      return hasDecorator(path, source)
        ? {
            contents: ts.transpileModule(source, {
              compilerOptions: options,
              fileName: path,
            }).outputText,
            // what `jsx: preserve` leaves in it is esbuild's
            loader: path.endsWith('x') ? 'jsx' : 'js',
          }
        : undefined;
    });
  },
});

/** Asked of the parser, never of the text: strings and comments can not lie. */
export const hasDecorator = (path: string, source: string): boolean => {
  // parsing costs time, and most files have no `@` at all
  if (!source.includes('@')) return false;
  const visit = (node: ts.Node): boolean =>
    (ts.canHaveDecorators(node) && !!ts.getDecorators(node)?.length) ||
    !!ts.forEachChild(node, (child) => visit(child) || undefined);
  return visit(ts.createSourceFile(path, source, ts.ScriptTarget.Latest));
};

const problem = (d: ts.Diagnostic) =>
  ts.flattenDiagnosticMessageText(d.messageText, '\n');

/** The project's own, `extends` included; the source map goes into the file. */
const compilerOptions = (tsconfig: string): ts.CompilerOptions => {
  const { config, error } = ts.readConfigFile(tsconfig, ts.sys.readFile);
  if (error) throw new Error(problem(error));
  const { options } = ts.parseJsonConfigFileContent(
    config,
    ts.sys,
    ts.sys.resolvePath(`${tsconfig}/..`),
  );
  return options.sourceMap
    ? {
        ...options,
        sourceMap: false,
        inlineSourceMap: true,
        inlineSources: true,
      }
    : options;
};
