## 2026-12-14 - plugin-versions: lambforge.yaml plugin.version, plugin:install --plugin-version, version in plugin:installed

**Feature:** plugin-versions · **Type:** feat

- `src/commands/plugin/install.ts` + `index.ts`: `plugin.version` from the
  spec, or `--plugin-version <x.y.z>`, which wins, is sent as
  `installPlugin(version)`. Omitted = the server's default there (MongoDB
  8.0.40; 6.0.19 on machines without AVX).
- `src/services/gql-client.ts`: `installPlugin(..., version)`.
  `InstalledPluginFragment` asks for `version` and `versionLabel`.
  `plugin:installed` shows a `version` column.
- `src/schema/lambforge.schema.json`: `plugin.version`, an exact version
  (`^\d+\.\d+\.\d+$`), never "latest". The same block is in gql-fission's
  two copies.
- `src/@introspection/index.ts`: hand-patched `IInstalledPlugin` version
  fields.
- README "MongoDB versions", slice doc `docs/features/plugin-versions.md`.
- **Release after** graphql-server-lambdas is deployed. An older API
  refuses the `version` argument and field.
- **Test:** `npx jest test/plugin-versions.spec.ts` (3: the spec value,
  the flag wins, the schema refuses "latest" / "8.0"). The plugin-backups
  spec expects the new fifth argument.
- **Debug:** "Unknown argument version" or "Cannot query field version":
  the API does not have plugin-versions yet. "MongoDB x is not offered" or
  "...no AVX...": the server refused the version for that cluster.
- **Verification:** the gcli jest suite passes (46 suites, 340 tests). `tsc`
  and `eslint` are clean.
