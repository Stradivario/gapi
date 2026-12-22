# cli-browser-login - gcli slice

Canonical doc: graphql-server `docs/features/cli-browser-login.md`.

- `src/commands/auth/browser-login.ts`: start, poll and wait over
  unauthenticated gateway calls, and opening the browser (child_process).
  The answer is a one-time ticket and who takes it (`issuer`).
- `src/commands/auth/login.ts`: no `--token` runs the browser flow;
  `loginWithToken$` is the shared path that writes `~/.graphql-server/`
  (`silent` for MCP). A ticket that does not work leaves the old login.
- `src/services/session.ts`: the sign-in itself (graphql-server plan 92). The
  ticket is exchanged at `<issuer>/token` for an access token (15 minutes) and
  a refresh token (each one works once). Both are in ONE file,
  `session.json`, mode 0600, replaced in one step. `session$()` renews 5
  minutes before the end and is what `getConfig()` reads for every request.
  The API address is in the same file, so a token never meets the server of
  another login; a renewal that finds a newer login in the file keeps that
  one. The second try comes within the 10 seconds in which the page answers a
  repeated renewal (later = a stolen token, the session ends). `mcp:start`
  stops with a message when gcli was signed in to another server meanwhile.
  Until 1.9 there were four files that anybody on the machine could read
  (`token`, `refresh`, `key`, `generation-time`, and `url`, `upload-url`): removed at the next login.
- `src/commands/auth/login-urls.ts`: `defaultUploadUrl(apiUrl)` = the API
  URL's origin + `/upload-lambda` (no `--url` -> `https://api.lambforge.com`);
  `resolveUploadUrl(uploadUrl, apiUrl)` - an explicit `--uploadUrl` wins.
  Used by `loginWithToken$` and by `GraphqlClienAPI.getConfig()` (missing or
  `uploadUrl` not in the file -> derived from `url`).
- `--ci`: `--token` is a project API key, kept as it is and never renewed.
  There is no `--key` any more.
- `src/commands/proxy/login-gate.ts`: `mcp:start` before login serves only
  `LambforgeLogin`.
- "Your sign-in has ended": ended in Profile -> Active sessions, a new
  password, 30 unused days, or an old copy of `session.json` was put back (a
  refresh token used twice ends the sign-in).
- Tests: `test/session.spec.ts`, `test/browser-login.spec.ts`, `test/login-urls.spec.ts`.

