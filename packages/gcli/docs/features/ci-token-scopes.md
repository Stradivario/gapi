# ci-token-scopes (gcli slice)

**Canonical doc:** `graphql-server/docs/features/ci-token-scopes.md` ·
**Since:** 2026-10-19

gcli itself enforces nothing - a CI/CD token (`gcli login --ci --token …`)
is checked by the services. What this package owns:

- Every project command maps to one permission (README → CI/CD
  Integration has the table). A refused command prints the service error
  `ci-token-missing-scope: <operation> needs <scope>` /
  `ci-token-lambda-not-allowed` / `ci-token-wrong-project`.
- `mq-trigger:list/create/update/delete`
  (`src/commands/triggers/message-queue/`, `GraphqlClienAPI.
  listMessageQueueTriggers / saveMessageQueueTrigger / deleteMessageQueueTrigger`)
  - the `mq-trigger:*` permissions had no CLI before. `update` reads the
  current trigger and sends it with the given flags on top
  (`mergeOverExisting`): the service hands the payload to Fission as the
  whole spec and picks the cluster by `lambdaName`, so a partial payload
  would drop settings. Counts are validated as whole numbers
  (`toTriggerInput`). The trigger types are declared in `gql-client.ts`
  (not in the bundled introspection yet).
- `token:list` / `token:create` / `token:revoke` / `token:scopes`
  (`src/commands/token/`, `TokensApi` in `src/services/platform-api.ts`,
  plan 68): project API keys. Every new key is an `lfk_` API key and
  always has scopes - `--scope <id>` (repeat), `--all-deploy` (the old
  deploy rights: lambda:read/deploy/create + environment:read/write),
  `--lambda`, `--agent` (id / name / type, resolved to ids). An unknown
  scope warns and is still sent. The key is printed once. `token:list`
  marks old JWT tokens as `legacy token` until they are deleted.
- Not for CI tokens: `runner:*`, `project:list`, `mcp:start`.

**Test:** `npx jest test/mq-trigger.spec.ts test/token-billing-p68.spec.ts`.

## token:update (plan 68)

`gcli token:update <id|name>` changes an API key in place through graphql-server `updateToken` - the key string stays the same, the next call has the new rights. `--add-scope` / `--remove-scope` edit the current list (read with `listTokens`), `--scope` replaces it (not both); `--lambda` / `--all-lambdas` and `--agent` / `--all-agents` set or clear the limits; `--name` renames. Only what is given is sent. Old JWT tokens and revoked keys are refused by the server. Human-only on the server side: works with `gcli login` (a person), not through MCP.
