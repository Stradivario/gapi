# Plugin backups - gcli slice (feature `plugin-backups`)

**Status:** built 2026-12-14 (not released). Canonical doc:
graphql-server-lambdas `docs/features/plugin-backups.md`.

What gcli does:

- **`lambforge.yaml` `plugin.backups`.** The schema is in
  `src/schema/lambforge.schema.json`. Its fields are `schedule` (`enabled`,
  `frequency` EVERY_6_HOURS | EVERY_12_HOURS | DAILY | WEEKLY, `time` HH:MM,
  `weekday` 0-6, `timezone`), `retention` (`daily`, `weekly`, `monthly`),
  `databases` (empty = all) and `target` (`platform` only for now).
  - `gcli plugin:install` installs the plugin first, then calls
    `updatePluginBackupSettings` with only the keys the spec sets (owner or
    admin).
  - Restore is never part of the spec.
  - The same schema is in gql-fission `src/schemas/lambforge.json` and the
    editor's `LAMBFORGE_SCHEMA`; keep all three equal.
- **`gcli plugin:backups`** shows the schedule and the list of backups (date,
  status, size, databases, by).
- **`gcli plugin:backup-now`** starts a backup that runs in the background.
- Both commands take `-n` (default `mongodb-plugin`) and `-c` (the cluster).

## Files

| Path | What |
|---|---|
| `src/commands/plugin/backups.types.ts` | spec / view types, fragment, `settingsOfSpec`, `sizeLabel` |
| `src/commands/plugin/backups.ts` | `plugin:backups`, `plugin:backup-now` |
| `src/commands/plugin/install.ts` | applies `plugin.backups` after the install |
| `src/services/gql-client.ts` | `pluginBackups`, `updatePluginBackupSettings`, `backupPluginNow` |
| `test/plugin-backups.spec.ts` | the above, API mocked |
