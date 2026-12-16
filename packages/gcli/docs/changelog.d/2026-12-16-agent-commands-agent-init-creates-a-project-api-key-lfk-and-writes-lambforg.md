## 2026-12-16 - agent-commands: agent:init creates a project API key (lfk_) and writes @lambforge/sdk routes; secret agent keys point to token:create (plan 68)

**Feature:** agent-commands · **Type:** feat

Plan 68 retires secret agent keys for customer projects, so `agent:init`
no longer makes one.

- `agent:init` (`init.ts`): the server key is a project API key from
  `createToken` (`TokensApi.create`): scopes `agents:session` +
  `usage:read`, `agents: [<agent id>]`, name `<agent> server (agent:init
  YYYY-MM-DD HH:MM)` (`initKeyName` - API key names are unique per project,
  so a re-run with `--new-key` does not collide). `.env` gets
  `LAMBFORGE_API_KEY` and `LAMBFORGE_AGENT`; `LAMBFORGE_PROJECT_ID` is no
  longer written (the key knows its project). An existing
  `LAMBFORGE_API_KEY` is kept (no new key without `--new-key`); an old
  `LAMBFORGE_KEY` gets a warning to remove it and revoke that secret agent
  key. Next steps: `npm i @lambforge/sdk @lambforge/agent-chat rxjs`.
- Templates (`init-templates.ts`): `import { Lambforge } from
  '@lambforge/sdk'`, `new Lambforge({ apiKey: process.env.LAMBFORGE_API_KEY })`,
  `lf.agents.sessions.create(...)`, `lf.ai.usage(...)`, for express, next
  (TS/JS), fastify and node.
- `agent:key:create --kind secret` still works until removal and prints
  `SECRET_KEY_NOTE` ("for servers use gcli token:create (an API key, lfk_)
  ..."); its help says the secret kind is being retired.
- **Test:** `npx jest test/agent-init.spec.ts test/agent-commands.spec.ts`
  (createToken variables, `.env` contents, sdk calls in every template, the
  old `LAMBFORGE_KEY` warning, the key-create note).
- **Debug:** `already-exist-token-with-this-name` = two runs in the same
  minute; wait or rename. `Unknown argument "agents" on field
  createToken` = graphql-server without plan 68 V1. The sample routes need
  `@lambforge/sdk` 0.1.0+ published.
- **Verification:** jest 49 suites / 390 tests green, `tsc --noEmit` and
  eslint clean, bundle built and `agent:init --help` checked.
