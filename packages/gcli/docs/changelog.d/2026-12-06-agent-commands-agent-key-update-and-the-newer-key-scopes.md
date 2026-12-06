## 2026-12-06 - agent-commands: agent:key:update and the newer key scopes

**Feature:** agent-commands · **Type:** feat

- New `gcli agent:key:update <id>` (`src/commands/agent/keys.ts` `updateKey`,
  `AgentsApi.updateKey` -> `updateAgentKey`): `--add-scope` / `--remove-scope`
  change the current list (read with `listAgentKeys`), `--scope` replaces it,
  `--name` renames. The key string stays the same - a server keeps its secret.
- `agent:key:create --scope` now accepts every key scope: agents:session,
  agents:manage, skills:manage, knowledge:manage, embeddings:create (it
  refused the S3 scopes and embeddings before).

**Test:** `test/agent-key-update.spec.ts` (3 tests).
**Debug:** "No agent key <id> in this project" = wrong id or `-p`; "Unknown
scope" = not in `SCOPES`; a backend refusal = not a project manager / MFA /
revoked key.
**Verification:** jest + tsc + eslint clean; released with the next gcli patch.
