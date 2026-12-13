## 2026-12-13 - plugin-backups: lambforge.yaml plugin.backups, plugin:backups and plugin:backup-now

**Feature:** plugin-backups · **Type:** feat

- `src/schema/lambforge.schema.json`: `plugin.backups` (schedule,
  retention, databases, target `platform`) - the same block in gql-fission
  `src/schemas/lambforge.json` and the editor's `LAMBFORGE_SCHEMA`.
- `plugin:install` applies `plugin.backups` after the install through
  `updatePluginBackupSettings` (only the keys the spec sets). Restore is
  never part of the spec.
- New `plugin:backups` (schedule + list) and `plugin:backup-now` (starts a
  backup in the background); `-n` defaults to `mongodb-plugin`.
- Needs graphql-server-lambdas with feature plugin-backups deployed first.
- **Test:** `npx jest --coverage=false test/plugin-backups.spec.ts` (4) and
  the whole suite.
- **Debug:** the API errors come through as is (403 = not owner/admin for
  the settings, 409 = a run is going); `gcli plugin:backups` shows the
  stored schedule.
- **Verification:** 45 suites / 337 tests pass, tsc and eslint clean. Not
  run against a live gateway.
