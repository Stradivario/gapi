# Exact MongoDB versions - gcli slice (feature `plugin-versions`)

**Status:** built 2026-12-14 (not released). Canonical doc:
graphql-server-lambdas `docs/features/plugin-versions.md`.

What gcli does:

- **`lambforge.yaml` `plugin.version`.** It is an exact `x.y.z` (schema
  `src/schema/lambforge.schema.json`, pattern `^\d+\.\d+\.\d+$`, examples
  8.0.40 / 7.0.50 / 9.0.9 / 6.0.19).
  - The server checks it against the cluster: an unknown version is
    refused, and so is anything but 6.0.19 on machines without AVX.
  - The same block is in gql-fission `src/schemas/lambforge.json` and the
    editor's `LAMBFORGE_SCHEMA`; keep all three equal.
- **`gcli plugin:install --plugin-version <x.y.z>`** wins over the spec.
  Omitted = the default on that cluster. (`--version` is taken by the
  program's own version flag.)
- **`gcli plugin:installed`** has a `version` column (`versionLabel`, e.g.
  "MongoDB 6.0.19").
- Changing the version of an installation is not offered (the canonical
  doc has the upgrade rules for later).

Test: `npx jest test/plugin-versions.spec.ts test/plugin-backups.spec.ts`.

Needs graphql-server-lambdas with plugin-versions. An older API answers
"Unknown argument version" / "Cannot query field version".
