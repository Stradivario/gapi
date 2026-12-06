# agent-commands - `gcli agent:*`

Project agents and embedding them on your own site (graphql-server plan 51;
the API: graphql-server `docs/features/embeddable-agents.md`; the SDK:
`@lambforge/agents`). Signed in as you (`gcli login`), so the dashboard's
rules apply: project managers, MFA where the dashboard asks for it.

| Command | What |
|---|---|
| `agent:list [-p] [--json]` | agents with MCP server, tool count, model, published + identity, sites |
| `agent:create --name --type --instructions \| --instructions-file [--tools a,b] [--mcp <lambda>] [--model] [--description] [--no-active]` | `createProjectAgent`; `--mcp` = an MCP-server lambda by name or id |
| `agent:update <agent> [same flags]` | only the flags given (`<agent>` = name, type in any case, or id) |
| `agent:delete <agent>` | |
| `agent:publish <agent> [--origin url]... [--identity auto\|signed\|forward] [--welcome] [--suggestion]... [--show-tool-details] [--max-messages n] [--max-message-length n] [--retention-days n]` | `updateAgentEmbed(published: true)`; warns when no site is allowed yet (browsers are refused). Only an explicit `false` (agent:unpublish) unpublishes: commander passes the Command as a third argument, which used to be sent in the request ("Converting circular structure to JSON") |
| `agent:unpublish <agent>` | `published: false` |
| `agent:key:list` | prefix, kind, scopes, agents, sites, last use, status (never the key) |
| `agent:key:create --name [--kind secret\|publishable] [--scope agents:session\|agents:manage\|skills:manage\|knowledge:manage\|embeddings:create]... [--agent a]... [--origin url]... [--expires iso]` | prints the key ONCE; a secret key needs a scope, a publishable key a site |
| `agent:key:update <id> [--add-scope s]... [--remove-scope s]... [--scope s]... [--add-agent a]... [--remove-agent a]... [--agent a]... [--all-agents] [--name n]` | changes what an existing key may do and which agents it may use (id, name or type); the key string stays the same (a server keeps its secret) |
| `agent:key:revoke <id> [--revoke-sessions]` | |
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

Repeatable flags take `--x a --x b` or `--x a,b`. Code:
`src/commands/agent/` (`agents.ts`, `keys.ts`, `skills.ts`, `skill-files.ts`, `knowledge.ts`, `knowledge-files.ts`, `shared.ts`),
`src/services/agents-api.ts` (the operations).

Not here (dashboard only, by design): extra MCP servers, identity
providers.

Skills are off until an admin enables them for the plan (entitlement):
the server's refusal is printed as is.

Test: `npx jest test/agent-commands.spec.ts test/agent-skill-commands.spec.ts`.
