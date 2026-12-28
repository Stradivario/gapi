# Project guard: which project a command works on

**Status:** built 2026-12-12 (gcli 1.8.311). Feature slug `project-guard`.

gcli never deploys into the wrong project by accident. Before this change, a
command without `--project` used the global `gcli project:use` file. On
2026-12-10 that file pointed at another project. A hand deploy of Legends
created its `engine` and `backend` lambdas in that project, and they
connected to Legends' plugins (`TASK-project-network-isolation.md`, part 3).

## How it works

The project is chosen in this order (`resolveProject` in `src/helpers.ts`):

1. `--project`;
2. `project.id` of the nearest `lambforge.yaml` (or `.yml`). gcli walks up
   from the current folder, so one file at the repository root covers every
   app below it. A `lambforge.yaml` without `project` does not stop the walk;
3. the global `gcli project:use`.

```yaml
# lambforge.yaml at the repository root
project:
  id: 6a12645b8612c3960bff2e3e
  name: legends
```

Every command follows this order, including reads such as `lambda:list` and
logs. Commands that **change** something call `projectForChange` /
`projectIdForChange`. These cover lambda create/update/delete, environment
create/update/delete, cron and mq triggers, `domain:apply`, plugin
install/uninstall, rabbitmq create/delete/declare-queue,
cluster create/apply/teardown and `repo:apply`, which reads the pin from the
repository root. The cluster commands that go through
`resolveClusterTarget(cmd, { change: true })` are covered as well: scale,
scale:control-planes, autoscale, single-node, multi-node, load-balancer,
attach, detach, pause, reset-machine, node-storage, and runtime when it is
given changes. The cluster reads (nodes, plan, health, scale-events,
talosconfig, pod-placement) only resolve the project. They also:

- **stop** when `--project` is not the folder's project;
- **stop** when the folder's `project.name` is not the real project's name.
  This catches a `lambforge.yaml` copied from another repository;
- print `Project: <name> (<id>) - from <file | --project | gcli project:use>`,
  plus a note when the global default was set but not used.

The global flag `--force-project` lifts both stops. Every command accepts it,
because `main()` removes it from argv before commander parses. The
environment variable `LAMBFORGE_FORCE_PROJECT=1` does the same.

`lambda:create` also asks `Create a NEW lambda in project X (from gcli
project:use)?` when the project came only from the global default. Off a
terminal it stops unless `--yes` is given; the message names both ways on
(pin the project in the root `lambforge.yaml`, or `--yes`). `lambda:update` never creates
anything: the API answers `missing-lambda`.

## Files

- `src/project/project-pin.ts` - `readProjectPin`, `findProjectPin`,
  `pickProject`, `projectConflict`, `describeSource`, and the
  `--force-project` flag.
- `src/helpers.ts` - `resolveProject`, `parseProjectId` (id only, for
  reads), `projectForChange`, `projectIdForChange`.
- `src/commands/lambda/helpers/index.ts` - `confirmCreateOnDefault`.
- `src/schema/lambforge.schema.json` - the `project` key, so
  `gcli validate` does not warn about it.
- `src/commands/project/use.ts` - prints that a folder's `lambforge.yaml`
  wins over the default.

## How to test

- `npx jest --coverage=false test/project-guard.spec.ts`: the walk up, the
  order, the conflict, the name check, `--force-project`, and the case with
  no project at all.
- Manual check, safe because it changes nothing:
  - in `legends/apps/engine`, `gcli lambda:list` lists the Legends lambdas
    whatever `project:use` says;
  - `gcli lambda:delete --name x --project <other id>` stops with "This
    folder belongs to project legends".

## How to debug

- Wrong project? Every changing command prints a `Project:` line that names
  its source. `from gcli project:use` means no `lambforge.yaml` above the
  folder has a `project`.
- "says project X, but <id> is Y" means `project.name` in that
  `lambforge.yaml` is out of date or the id was pasted wrong.

## Known limits

- Every command that changes a project goes through the guard. Besides
  the ones above, that is:
  - `agent:*`: create, update, delete, publish/unpublish, key create/update,
    skill create/update/delete/set/push, knowledge create/delete/push/set;
  - `sleep-schedule:*`: set, delete, sleep, wake;
  - `plugin:auto-grow`, `plugin:resources --apply`, and
    `lambda:resources --auto|--fixed`;
  - `workflow:*`: apply, run, cancel, delete, trigger:add, trigger:remove,
    through `withProject(..., { change: true })`;
  - `workspace:start` when it registers a workspace; it looks for the pin
    from the workspace folder.
- Not guarded, because they work on an exact id and have no project to
  get wrong: `agent:key:revoke <id>`, `workspace:delete`, `runner:*` and
  `cluster:kubeconfig`.
- `plan` and `apply` look for the pin from the repository root, not the
  current folder.
- `lambda:new` is still a stub, so nothing writes `project:` for you yet.
