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
| `agent:publish <agent> [--origin url]... [--identity auto\|signed\|forward] [--welcome] [--suggestion]... [--show-tool-details] [--max-messages n] [--retention-days n]` | `updateAgentEmbed(published: true)`; warns when no site is allowed yet (browsers are refused) |
| `agent:unpublish <agent>` | `published: false` |
| `agent:key:list` | prefix, kind, scopes, agents, sites, last use, status (never the key) |
| `agent:key:create --name [--kind secret\|publishable] [--scope agents:session\|agents:manage]... [--agent a]... [--origin url]... [--expires iso]` | prints the key ONCE; a secret key needs a scope, a publishable key a site |
| `agent:key:revoke <id> [--revoke-sessions]` | |

Repeatable flags take `--x a --x b` or `--x a,b`. Code:
`src/commands/agent/` (`agents.ts`, `keys.ts`, `shared.ts`),
`src/services/agents-api.ts` (the operations).

Not here (dashboard only, by design): extra MCP servers, identity
providers.

Test: `npx jest test/agent-commands.spec.ts`.
