## 2026-12-28 - build-decorators: a class keeps its constructor types whatever quotes its file has

**Feature:** build-decorators · **Type:** fix

- `gcli build` asks TypeScript's parser whether a file has a decorator (`src/commands/build/decorators.ts`). `@anatine/esbuild-decorators` guessed it with regular expressions: an empty string (`''`) hid the decorator, and the class was bundled without the types of its constructor, silently. The dependency is gone.
- **Test:** `npx jest --coverage=false test/build-decorators` (quotes, comments, templates, `extends` in tsconfig, no metadata wanted).
- **Debug:** `X = __decorateClass(` in a bundle = compiled by esbuild alone; see the feature doc.
- **Verification:** all 421 tests, types, lint. Old and new builds of 14 real services compared: the same bundles, except the files the old one had missed. The file that broke Meet's summaries is broken by the old build and right with the new one.
