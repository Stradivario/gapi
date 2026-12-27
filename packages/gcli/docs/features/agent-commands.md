# agent-commands - `gcli agent:*`

Project agents and embedding them on your own site (graphql-server plan 51;
the API: graphql-server `docs/features/embeddable-agents.md`; the SDK:
`@lambforge/agents`). Signed in as you (`gcli login`), so the dashboard's
rules apply: project managers, MFA where the dashboard asks for it.

| Command | What |
|---|---|
| `agent:list [-p] [--json]` | agents with MCP server, tool count, model, published + identity, sites |
| `agent:create --name --type --instructions \| --instructions-file [--tools a,b] [--mcp <lambda>] [--model] [--description] [--no-active]` | `createProjectAgent`; `--kind audio [--language bg]` = an agent that turns sound into text (graphql-server `docs/features/audio-agents.md`): no instructions, tools or MCP server, `--model` defaults to `audio/openai/whisper-large-v3`, `--language none` = found by the model; `--mcp` = an MCP-server lambda by name or id |
| `agent:update <agent> [same flags] [--fallback-model m\|none] [--live-answer\|--no-live-answer] [--session-model m]...` | only the flags given (`<agent>` = name, type in any case, or id). Plan 67 B: `--fallback-model` -> `updateProjectAgent` `fallbackModelName`; `--live-answer` / `--session-model` (REPLACES the list, `none` = empty) -> `updateAgentEmbed` `liveAnswer` / `sessionModels` |
| `agent:delete <agent>` | |
| `agent:publish <agent> [--origin url]... [--identity auto\|signed\|forward] [--welcome] [--suggestion]... [--show-tool-details] [--max-messages n] [--max-message-length n] [--retention-days n]` | `updateAgentEmbed(published: true)`; warns when no site is allowed yet (browsers are refused). Only an explicit `false` (agent:unpublish) unpublishes: commander passes the Command as a third argument, which used to be sent in the request ("Converting circular structure to JSON") |
| `agent:unpublish <agent>` | `published: false` |
| `agent:key:list` | prefix, kind, scopes, agents, sites, last use, status (never the key) |
| `agent:key:create --name [--kind secret\|publishable] [--scope agents:session\|agents:manage\|skills:manage\|knowledge:manage\|embeddings:create\|usage:read\|budgets:manage\|webhooks:manage]... [--agent a]... [--origin url]... [--expires iso]` | prints the key ONCE; a secret key needs a scope, a publishable key a site. A secret key also prints "for servers use gcli token:create" (plan 68: secret agent keys are retired, servers use a project API key) |
| `agent:key:update <id> [--add-scope s]... [--remove-scope s]... [--scope s]... [--add-agent a]... [--remove-agent a]... [--agent a]... [--all-agents] [--name n]` | changes what an existing key may do and which agents it may use (id, name or type); the key string stays the same (a server keeps its secret) |
| `agent:key:revoke <id> [--revoke-sessions]` | |
| `agent:usage [--agent a] [--subject s] [--tag k=v] [--days n \| --from d --to d] [--by day\|model\|agent\|subject\|conversation\|tag:<k>] [--fill-days] [--limit n] [--csv] [--json]` | plan 67 D: summary (period, cost in the report currency, conversations, answers, tokens) + a table for `--by` (default model; agent rows show name + model). `--by conversation` = `projectAgentConversationUsage` for the report period. `--csv` prints `projectAgentUsageCsv` raw (pipe it). `--fill-days` sends `fillDays: true` |
| `agent:budget:list` / `:set (--default \| --subject s \| --tag k=v) [--daily n\|none] [--monthly n\|none]` / `:delete <id>` / `:status [--subject s] [--tag k=v]...` | plan 67 E: `agentBudgets`, `setAgentBudget` (upsert by target; only the amounts given are sent, `none` = null = no limit), `deleteAgentBudget`, `agentBudgetStatus` |
| `agent:webhook:list` / `:create --url --event e... [--agent a]... [--include-text] [--name]` / `:update <id> [...] [--active\|--no-active]` / `:delete` / `:rotate` / `:test <id>` / `:deliveries [<id>] [--limit] [--after]` / `:redeliver <deliveryId>` | plan 67 F. create/rotate print the signing secret ONCE with a warning; events are checked against the contract list, the URL must be https (the server checks it fully) |
| `agent:versions <agent> [--show n]` / `agent:restore <agent> <version> [--note]` | plan 67 B: `projectAgentInstructionVersions`, `restoreProjectAgentInstructions` |
| `agent:experiment <agent> (--version-b n --split p \| --stop)` / `agent:experiment:results <agent> [--days n]` | `setProjectAgentExperiment`, `projectAgentExperiment`: per-arm table with cost per answer and satisfaction (currency read from `projectAgentUsage`) |
| `agent:init [--agent a] [--framework express\|next\|fastify\|node] [--dir .] [--new-key] [-y]` | plan 67 J, plan 68: asks to git-ignore `.env` (first, so a "no" in CI leaves no key behind), creates a project API key with `createToken` (`lfk_`, agents:session + usage:read, `agents: [<agent id>]`, name `<agent> server (agent:init YYYY-MM-DD HH:MM)` - names are unique per project) unless `.env` already has `LAMBFORGE_API_KEY` (`--new-key` makes one and prints it, never overwrites), appends missing `LAMBFORGE_API_KEY` / `LAMBFORGE_AGENT` (the agent id; the key knows its project), warns when `.env` still has the old `LAMBFORGE_KEY` (a secret agent key - revoke it), writes the session route (GET + POST `/api/agent-session` - `<lambforge-agent-chat token-url>` fetches with GET) and the usage route (GET `/api/agent-usage`) with `@lambforge/sdk` (`new Lambforge({ apiKey })`, `lf.agents.sessions.create`, `lf.ai.usage`) from TS string templates (`init-templates.ts`; an existing file gets a `.lambforge` sibling), prints next steps and the browser snippet |
| `agent:skill:list [-p] [--json]` | project skills (plan 52): name, title, project default, agents using it, version |
| `agent:skill:create --title \| --name --instructions \| --instructions-file [--description] [--example q]... [--project-default]` | `createProjectSkill`; `--description` = when to use it (all an `auto` agent sees) |
| `agent:skill:update <skill> [same flags]` | only the flags given; every change is a new version (`<skill>` = name or id) |
| `agent:skill:delete <skill>` | also removes it from its agents |
| `agent:skill:set <agent> [--skill name[:always\|auto]]... [--no-project-skills]` | `setAgentSkills`: REPLACES the agent's list; no `--skill` = none of its own |
| `agent:skill:create/update ... [--knowledge collection]...` | collections opened with the skill (S2) |
| `agent:skill:push <SKILL.md \| folder>... [--dry-run]` | S3: front matter `name`, `description`, optional `title`, `examples`, `knowledge`, `project-default`; body = instructions. A folder = its SKILL.md + `<name>/SKILL.md`. Matched by name: created, updated with only the changed fields (no new version when nothing changed) |
| `agent:skill:pull <skill> [file\|folder]` | the skill as SKILL.md (printed without a target) |
| `agent:knowledge:list` / `:items <collection>` | collections (default = project memory) and their items |
| `agent:knowledge:create --name \| --title [--description]` / `:delete <collection>` | |
| `agent:knowledge:push <collection> <path>... [--create] [--no-prune] [--dry-run]` | `syncKnowledgeItems`: markdown sections (H1-H3; title "<file> › H2 › H3"; aligned tables compacted; long sections split at lines, a split table repeats its header), JSON `[{title, text}]`, txt/csv = one item. The collection ends up equal to the files; only changed items are re-embedded - safe in CI with a token with `knowledge:write` |
| `agent:knowledge:search <query> --collection c...` | what an agent with those collections finds |
| `agent:knowledge:set <agent> [--collection c]...` | `setAgentKnowledge`: REPLACES the list |

An agent key scope this gcli does not know is a WARNING and is still sent
(Mathira 2026-12-15: an older gcli refused `usage:read`); the server checks
scopes.

Repeatable flags take `--x a --x b` or `--x a,b`. Code:
`src/commands/agent/` (`agents.ts`, `keys.ts`, `skills.ts`, `skill-files.ts`, `knowledge.ts`, `knowledge-files.ts`, `usage.ts`, `budgets.ts`, `webhooks.ts`, `versions.ts`, `init.ts`, `init-templates.ts`, `shared.ts`),
`src/services/agents-api.ts` (the operations).

Not here (dashboard only, by design): extra MCP servers, identity
providers.

Skills are off until an admin enables them for the plan (entitlement):
the server's refusal is printed as is.

Test: `npx jest test/agent-commands.spec.ts test/agent-skill-commands.spec.ts test/agent-key-update.spec.ts test/agent-p67-commands.spec.ts test/agent-init.spec.ts`.
