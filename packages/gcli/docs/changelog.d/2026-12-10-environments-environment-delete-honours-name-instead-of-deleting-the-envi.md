## 2026-12-10 - environments: environment:delete honours --name instead of deleting the environment of the folder's spec

**Feature:** environments · **Type:** fix

- `src/commands/environment/delete-environment.ts`: `--name` names the environment to delete and wins over any
  spec; the spec (`--spec`, else env.yaml / lambforge.yaml in the folder) decides only without it. Before,
  `--name` was read by nobody: `environment:delete --name cluster-worker --force` run in cluster-provisioner/
  deleted that folder's live shared environment `nodejs-graphql-cluster-ops` (2026-12-09). The help text says so.
- **Test:** `npx jest --coverage=false test/environment-delete.spec.ts`.
- **Debug:** the success line prints the deleted environment's name; a refusal "used by at least one function"
  means functions still run on THAT environment - check the name before `--force`.
- **Verification:** 2 new specs green, tsc clean, eslint clean.
