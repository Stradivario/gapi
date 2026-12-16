## 2026-12-16 - ci-token-scopes: gcli token:update - change an API key's rights in place, same key (plan 68)

**Feature:** ci-token-scopes · **Type:** feat

- `commands/token/{index,tokens}.ts` `token:update <id|name>`: `--name`, `--scope` (full list) or `--add-scope` / `--remove-scope`, `--lambda` / `--all-lambdas`, `--agent` / `--all-agents`, `--json`. Finds the key in `listTokens` (id or name), computes the new scope list, sends only what changes to graphql-server `updateToken` (`TokensApi.update`). Same key - nothing to change where it is used.
- **Test:** `npx jest test/token-billing-p68.spec.ts` (token:update block).
- **Debug:** "You are not authorized" = MFA not set up on the account, or the call came through MCP (human-only).
- **Verification:** 28/28 in the spec, tsc, eslint.
