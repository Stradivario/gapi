# Features

Living docs, one per feature (current state). The change history of a
feature is in `docs/changelog.d/` - `node scripts/changelog.mjs render --feature <slug>`.

## Writing a feature doc

One file per feature, `docs/features/<feature>.md`, named by the same
kebab-case slug the changelog uses (`node scripts/changelog.mjs features`). It
describes what is true NOW - history goes in `docs/changelog.d/`
(`node scripts/changelog.mjs render --feature <feature>`). Update it in the same
commit as the change. A feature spanning several repos has ONE canonical doc
(in the repo that owns most of it) and a short slice doc in each other repo
that links to it.

Outline (drop sections that don't apply):

1. **Header** - status + date, feature slug, one paragraph: what the user gets.
2. **How it works** - the flow, end to end; a small diagram if it helps.
3. **Files** - where each part lives (path -> responsibility).
4. **Config / limits** - env vars, timeouts, quotas, entitlements.
5. **How to test** - exact commands/specs, plus manual steps for what has
   no automated coverage.
6. **How to debug** - symptom -> where to look (log prefixes, collections,
   flags). This is the section future-you will need most.
7. **Security model** - who can do what, what is validated where.
8. **Known limits / next steps.**

## Features

| Feature | Doc | Notes |
|---|---|---|
| `local-ai-runners` | [local-ai-runners.md](local-ai-runners.md) | `runner:*` commands; canonical doc in graphql-server |
| `local-workspaces` | [local-workspaces.md](local-workspaces.md) | `workspace:*` commands - the chat agents edit files and run commands in a local directory; canonical doc in graphql-server |
| `lambforge-agent-skill` | [lambforge-agent-skill.md](lambforge-agent-skill.md) | The agent skill that teaches gcli + `mcp:start`; canonical doc in gql-fission |
| `plugin-versions` | [plugin-versions.md](plugin-versions.md) | lambforge.yaml `plugin.version`, `plugin:install --plugin-version`, version column in `plugin:installed`; canonical in graphql-server-lambdas |
| `plugin-backups` | [plugin-backups.md](plugin-backups.md) | `plugin.backups` in lambforge.yaml (applied by `plugin:install`), `plugin:backups`, `plugin:backup-now`; canonical doc in graphql-server-lambdas |
| `resource-rightsizing` | [resource-rightsizing.md](resource-rightsizing.md) | Plan 50 cost commands: `lambda:resources`, `plugin:resources`, `plugin:auto-grow`, `sleep-schedule:list/set/delete/sleep/wake` (+ `scaleOptions.sleepSchedule`), `project:savings`, `cluster:pod-placement`; canonical doc in graphql-server-lambdas |
| `dedicated-platform-cluster` | [dedicated-platform-cluster.md](dedicated-platform-cluster.md) | `cluster:status/health/scale/autoscale/...` commands; canonical doc in lambforge-agent |
| `ci-token-scopes` | [ci-token-scopes.md](ci-token-scopes.md) | Which permission each command needs; `mq-trigger:*` commands; `token:*` API keys (lfk_, plan 68); canonical doc in graphql-server |
| `billing-api` | [billing-api.md](billing-api.md) | `project:bill`, `project:cost`, `project:invoices`, `project:bill:csv` (plan 68); canonical in graphql-server |
| `build-decorators` | [build-decorators.md](build-decorators.md) | `gcli build` keeps constructor types for dependency injection |
| `workflows` | [workflows.md](workflows.md) | `workflow:*` commands incl. AI drafts (`workflow:generate`); canonical doc in graphql-server-lambdas |
| `virtual-clusters` | [virtual-clusters.md](virtual-clusters.md) | cluster:create --virtual, provider: vcluster (slice; canonical in graphql-server-functions) |
| `node-storage` | [node-storage.md](node-storage.md) | `cluster:attach --storage`, `cluster:node-storage`, `cluster.machines` in the cluster spec - slice; canonical in graphql-server-functions |
| `self-managed-nodes` | [self-managed-nodes.md](self-managed-nodes.md) | `cluster:attach/nodes/detach` - your own machine as a Talos worker (slice; canonical in graphql-server-functions) |
| `mcp-proxy` | [mcp-proxy.md](mcp-proxy.md) | `gcli mcp:start` - local stdio MCP server forwarding to the platform MCP endpoint; token refreshed per request |
| `setup-command` | [setup-command.md](setup-command.md) | `gcli setup`: gcli, the skill, the MCP server and the sign-in for Claude Code in one command |
| `cli-browser-login` | [cli-browser-login.md](cli-browser-login.md) | Slice (canonical: graphql-server): `gcli login` with no token through the browser; `mcp:start` LambforgeLogin |
| `lambda-site-url` | [lambda-site-url.md](lambda-site-url.md) | Slice (canonical: graphql-server-lambdas): `Site:` line after create/update |
| `function-egress` | [function-egress.md](function-egress.md) | Slice (canonical: graphql-server-lambdas): `function.egress` / `egressAllow` in lambforge.yaml - schema, payload, plan, export |
| `lambda-spread` | [lambda-spread.md](lambda-spread.md) | Slice (canonical: graphql-server-lambdas): replicas across machines (plan 33): `--spread` / `--spreadStrict`, yaml keys |
| `mq-triggers-yaml` | [mq-triggers-yaml.md](mq-triggers-yaml.md) | `queue:declare`, `mq-trigger:apply`, `queues:` / `triggers.mq` in `lambforge.yaml` (plan 34) |
| `cli-output` | [cli-output.md](cli-output.md) | How gcli prints: `ui` symbols/steps/tables, colour rules, `--json`, deploy follows the build |
| [time-triggers-yaml](time-triggers-yaml.md) | lambda:create / lambda:update apply `triggers.time` (create / keep / replace the one time trigger) |
| [domains-yaml](domains-yaml.md) | `domains:` in lambforge.yaml, `domain:apply` / `domain:list`, applied after every lambda deploy |
| [marketplace-apps](marketplace-apps.md) | Slice (canonical: graphql-server-lambdas): `marketplace:` in the root lambforge.yaml, `marketplace:check / submit / status` |
| [repo-plan](repo-plan.md) | `gcli validate` / `plan` / `export` over every lambforge.yaml of a repository; JSON Schema |
| [lambda-upload-zip](lambda-upload-zip.md) | What `uploadAsZip` zips: no dotfiles except `.well-known/` (1.8.284) |
| [hibernation](hibernation.md) | sleep-schedule:* commands and scaleOptions.sleepSchedule (slice; canonical in graphql-server-lambdas) |
| [lambda-scaling-and-resources](lambda-scaling-and-resources.md) | Slice: scale-up delay option (canonical in graphql-server-lambdas) |
- [agent-commands](agent-commands.md) - `gcli agent:*`: project agents, publishing (embedding), agent keys
| [environments](environments.md) | environment:* commands; delete by --name |
| [project-guard](project-guard.md) | Which project a command works on: --project > nearest lambforge.yaml `project` > project:use; changing commands stop on a mismatch (--force-project) |
