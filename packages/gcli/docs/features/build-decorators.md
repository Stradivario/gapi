# build-decorators

**Status:** 2026-12-28. `gcli build` / `gcli start` keep the types a
constructor asks for, so dependency injection works in the bundle.

## How it works

esbuild does not emit `design:paramtypes`. With `emitDecoratorMetadata` in the
project's `tsconfig.json`, `decoratorsPlugin` compiles every `.ts` / `.tsx`
file that has a decorator with TypeScript; all other files go straight to
esbuild. Whether a file has one is read from the syntax tree
(`hasDecorator`), never guessed from the text.

Until 1.9.1 this was `@anatine/esbuild-decorators` (last released in 2022). It
removed strings and comments with regular expressions first. An empty string
(`''`) before other quotes made it remove the decorator too: the class was
bundled without its types, with no warning, and got the wrong objects at run
time. Of 2253 files with decorators in our repositories it missed 11.

`minify: true` (`options.bundler`, or `--minify`) keeps the names of classes and
functions: modules are registered by the name of their class, and logs and
errors name them. Everything else is shortened and comments are gone.

## Files

- `src/commands/build/decorators.ts` - the plugin
- `src/commands/build/build.ts` - uses it when there is a `tsconfig.json`

## How to test

`npx jest --coverage=false test/build-decorators`

## How to debug

| Symptom | Look at |
|---|---|
| `this.x.y is not a function` on an injected service, only in the bundle | `gcli --version` below 1.9.2; `emitDecoratorMetadata` in `tsconfig.json` |
| Is a class affected? | the bundle: `X = __decorateClass(` = esbuild alone, `X = __decorate(` with `design:paramtypes` = fine |

## Known limits

Only TypeScript files. A package that comes as built JavaScript is taken as it is.
