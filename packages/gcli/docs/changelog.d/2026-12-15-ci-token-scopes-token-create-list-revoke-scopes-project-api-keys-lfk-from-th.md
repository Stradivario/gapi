## 2026-12-15 - ci-token-scopes: token:create/list/revoke/scopes - project API keys (lfk_) from the CLI (plan 68)

**Feature:** ci-token-scopes · **Type:** feat

Workstream 4 of graphql-server `docs/plans/68-platform-api-keys-sdk-and-billing.md` (contract V1, V2, V7).

- New area `src/commands/token/` (`index.ts` registration, `tokens.ts`
  actions), API calls in `src/services/platform-api.ts` (`TokensApi`).
  gcli had no CI/CD token commands before (tokens were made in the
  dashboard only).
- `token:create <name>` always sends `scopes` (owner 2026-12-15: every key
  is an `lfk_` API key, no more scope-less JWT tokens): `--scope <id>`
  (repeat / comma), `--all-deploy` preset (`lambda:read`, `lambda:deploy`,
  `lambda:create`, `environment:read`, `environment:write` - the old deploy
  rights without the sensitive `lambda:delete`), `--lambda <name>`,
  `--agent <id|name|type>` (names resolved through `listProjectAgents`, ids
  need no request; `agents` is sent only when given, so an older server
  still works for keys without agents). No scope = an error that lists the
  scope groups. An unknown scope is a warning and is still sent (as
  `agent:key` since 1.8.317). The key is printed once with a warning; a
  token that is not `lfk_` (old server) gets a warning.
- `token:list` shows kind (`api key (lfk_)` / `legacy token (fixed
  rights|scoped)`), key prefix, scopes, lambda + agent limits, status, and
  a hint to replace active legacy tokens. `token:revoke <id>`,
  `token:scopes` (the server's `ciTokenScopes` catalogue).
- **Test:** `npx jest test/token-billing-p68.spec.ts` (token half: create
  variables, agent resolution, required scopes + --all-deploy, unknown
  scope warning, list kinds, revoke).
- **Debug:** `Cannot query field "kind"/"keyPrefix"/"agents" on type
  CiTokensType` or `Unknown argument "agents"` = graphql-server without plan
  68 V1 (release order: gateway, graphql-server, then gcli).
  `ci-token-unknown-scope` comes from the server catalogue. An `lfk_` key
  is sent as the raw `authorization` header like every gcli token.
- **Verification:** jest 49 suites / 389 tests green (24 new), `tsc --noEmit` and
  eslint clean, bundle built and `token:* --help` checked.
