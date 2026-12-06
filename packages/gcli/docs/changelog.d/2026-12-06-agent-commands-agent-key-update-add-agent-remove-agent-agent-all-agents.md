## 2026-12-06 - agent-commands: agent:key:update --add-agent / --remove-agent / --agent / --all-agents

**Feature:** agent-commands · **Type:** feat

- `agent:key:update <id>` changes which agents a key may use, the key
  string unchanged (Accountant 2026-12-07: a second server agent,
  REMINDER_WRITER, on the "legal-news" key its lambda already holds - a
  new key would have printed a secret the coding agent must not see).
  `--add-agent` / `--remove-agent` read the key's current agents,
  `--agent` sets the full list, `--all-agents` = every published agent.
  An agent is named by id, name or type (`agentIdOf`, src/commands/agent/keys.ts);
  a change that leaves no agent is refused. `AgentsApi.updateKey` sends
  `agents` (graphql-server `updateAgentKey(agents:)`).
- **Test:** `npx jest test/agent-key-update.spec.ts` (add by type, replace,
  remove by name, all agents, unknown agent, empty result).
- **Debug:** "No agent ... in this project" = the name/type is not in
  `gcli agent:list`; the server answers "unknown agent" for an agent of
  another project.
- **Verification:** 6/6 specs, typecheck and eslint clean, README-CLI.md
  regenerated.
