## 2026-12-03 - agent-commands: gcli agent:* - agents, publishing and agent keys from the CLI

**Feature:** agent-commands · **Type:** feat

- New commands `agent:list / create / update / delete / publish /
  unpublish` and `agent:key:list / create / revoke`
  (`src/commands/agent/`, operations in `src/services/agents-api.ts`):
  Lambforge plan 51 phase 2 (embedded agents) from the CLI. Agents by name,
  type or id; MCP servers by name or id; keys printed once.
- **Test:** `npx jest test/agent-commands.spec.ts` (lookup, update with
  only the given flags, publish payload + no-site warning, key rules).
- **Debug:** refusals come from the API (`agent-key: ...`,
  `agent-publish: ...`, MFA) and print as they are.
- **Verification:** 38 suites / 296 tests, tsc clean, build OK;
  `agent:list` / `agent:key:list` against production (accountant project)
  and the missing-flags refusal of `agent:create`.
