## 2027-01-02 - build-decorators: A minified bundle keeps the names of its classes

**Feature:** build-decorators · **Type:** fix

- `gcli build` with `minify` passes `keepNames` to esbuild
  (`src/commands/build/build.ts`): modules are registered by the name of their
  class, and logs and errors name them. Without it they were one letter.
- **Test:** `npx jest --coverage=false test/build-minify`.
- **Debug:** a class is `a` in a log: `gcli --version` below 1.9.7.
- **Verification:** the new spec; the server tests of Home (70) and Meet (56)
  against bundles minified like this.
