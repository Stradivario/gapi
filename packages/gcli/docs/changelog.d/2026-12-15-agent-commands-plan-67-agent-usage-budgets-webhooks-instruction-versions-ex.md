## 2026-12-15 - agent-commands: plan 67 - agent:usage, budgets, webhooks, instruction versions + experiments, agent:init

**Feature:** agent-commands · **Type:** feat

Workstream C of graphql-server `docs/plans/67-agent-usage-controls-and-developer-kit.md` (section J; operations from D, E, F, B).

- `agent:usage` (`usage.ts`): summary + table by day / model / agent (name +
  model) / subject / conversation (`projectAgentConversationUsage`) /
  `tag:<key>` (`groupByTag`); `--tag k=v`, `--subject`, `--agent`, `--days` or
  `--from/--to`, `--fill-days` (`fillDays: true`), `--csv` (raw
  `projectAgentUsageCsv`), `--json`. Money via `Intl.NumberFormat` in the
  report's currency.
- `agent:budget:list|set|delete|status` (`budgets.ts`).
- `agent:webhook:list|create|update|delete|rotate|test|deliveries|redeliver`
  (`webhooks.ts`); the secret is printed once with a warning.
- `agent:versions`, `agent:restore`, `agent:experiment`,
  `agent:experiment:results` (`versions.ts`).
- `agent:update` + `--fallback-model` (agent), `--live-answer/--no-live-answer`
  and `--session-model` (embed).
- `agent:init` (`init.ts`, templates in `init-templates.ts`): key, `.env`,
  `.gitignore`, session + usage routes for express / next / fastify / node,
  browser snippet. The session route answers GET too - the chat element's
  `token-url` fetches with GET.
- Key scopes `budgets:manage`, `webhooks:manage`; an unknown scope is now a
  warning and is still sent (Mathira: an older gcli refused `usage:read`).

**Test:** `test/agent-p67-commands.spec.ts` (17), `test/agent-init.spec.ts` (7),
`test/agent-key-update.spec.ts` (+1).
**Debug:** a GraphQL "Cannot query field" on these commands = the server
without plan 67 (release order: graphql-server before gcli). `agent:init`
writes nothing over an existing file or variable - look for `*.lambforge.*`
siblings and the warnings.
**Verification:** jest (all 48 suites), tsc, `npm run lint` clean; bundle
built and `--help` checked; generated samples pass `node --check` / tsc.
