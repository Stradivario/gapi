## 2026-12-12 - project-guard: gcli takes the project from lambforge.yaml and stops deploys into another project

**Feature:** project-guard · **Type:** feat

- The project comes from `--project`, then from the nearest
  `lambforge.yaml` with `project: { id, name }` (walking up from the
  folder), and only then from the global `gcli project:use`. This is in
  `src/project/project-pin.ts` and `resolveProject` / `parseProjectId` in
  `src/helpers.ts`. Why: on 2026-12-10 a hand deploy of Legends followed a
  global default that pointed at another project and created two lambdas
  there.
- Commands that change something (lambda, environment, trigger, domain,
  plugin, rabbitmq, cluster create/apply/teardown, `repo:apply`) go through
  `projectForChange`. It prints `Project: <name> (<id>) - from <where>` and
  stops when `--project` is not the folder's project, or when
  `project.name` is not the real name. The global `--force-project` (or
  `LAMBFORGE_FORCE_PROJECT=1`) overrides both stops.
- `lambda:create` asks before creating in a project that came only from
  `project:use` (`--yes` for CI). `project:use` now says that a
  `lambforge.yaml` pin wins over it.
- The `project` key is added to `lambforge.schema.json`. Docs:
  `docs/features/project-guard.md` and the README section "Project Context".
- **Test:** `npx jest --coverage=false test/project-guard.spec.ts`
  (11 tests). The cron-create, environment-delete and
  cluster-apply-command specs now mock `projectIdForChange`.
- **Debug:** read the `Project:` line. "from gcli project:use" means no
  pin was found above the folder. The "belongs to project ..." error names
  the pinning file.
- **Verification:** the full suite passes (44 suites, 333 tests); tsc and
  eslint are clean. With the built release in `legends/apps/engine`:
  `lambda:list` listed the Legends lambdas, and `lambda:delete --project
  <accountant>` stopped with the guard message before any change.
