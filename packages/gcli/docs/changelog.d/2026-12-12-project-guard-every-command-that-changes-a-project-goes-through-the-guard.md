## 2026-12-12 - project-guard: every command that changes a project goes through the guard

**Feature:** project-guard · **Type:** feat

- The remaining changing commands now use `projectIdForChange`. That is
  every `agent:*` change (agents.ts, keys.ts, skills.ts, knowledge.ts),
  sleep-schedule set/delete/sleep/wake, `plugin:auto-grow`,
  `plugin:resources --apply`, `lambda:resources --auto|--fixed`, the
  workflow changes (`withProject(..., { change: true })` in apply, run,
  cancel, delete, trigger-add and trigger-remove) and `workspace:start`.
  `workspace:start` looks for the pin from the workspace folder, and a guard
  error is no longer hidden behind "No project selected".
- `parseProjectId(projectId, startDir)` now takes a start folder, so
  `plan` reads the pin from the repository root, as `apply` already did.
- The commands that work on an exact id stay as they are (key revoke,
  `workspace:delete`, runner, kubeconfig).
- **Test:** `npx jest --coverage=false test/workflow.spec.ts`. The "run
  --wait" test asserts that the guard is used.
- **Debug:** a changing command without a `Project:` line before its API
  call is not wired; grep for `parseProjectId(` in the changing functions.
- **Verification:** the full suite passes (44 suites, 333 tests), tsc is
  clean, and `gcli validate` and `gcli plan` in legends (root lambforge.yaml
  with only `project`) show 13 in sync and 0 errors.
