## 2026-12-12 - project-guard: cluster commands that change a cluster go through the project guard

**Feature:** project-guard · **Type:** feat

- `resolveClusterTarget(cmd, { change })` in
  `src/commands/cluster/helpers/cluster-change.ts` uses `projectIdForChange`
  when `change` is true and `parseProjectId` otherwise. The same helper
  serves reads, which is why the first project-guard change left it out.
- These pass `change: true`: scale, scale:control-planes, autoscale,
  single-node, multi-node, load-balancer, attach, detach, pause,
  reset-machine and node-storage. runtime passes it only when it is given
  changes. The reads (nodes, plan, health, scale-events, talosconfig,
  pod-placement) stay unguarded.
- **Test:** `npx jest --coverage=false test/cluster-scaling.spec.ts test/cluster-runtime.spec.ts`.
  The cluster:scale test asserts that the guard (`projectIdForChange`) is
  used and the read path (`parseProjectId`) is not.
- **Debug:** a cluster change prints `Project: <name> (<id>) - from ...`
  before the API call. No such line means the command still calls
  `resolveClusterTarget(cmd)` without `{ change: true }`.
- **Verification:** the full suite passes (44 suites, 333 tests); tsc and
  eslint are clean. Live in `legends/` with the global `project:use` still
  set to accountant: `cluster:scale --project <accountant>` stopped with the
  guard message. Without `--project` it printed
  `Project: legends ... - from legends/lambforge.yaml` plus the
  "project:use is not used here" note, then `missing-cluster` for the dummy
  id.
