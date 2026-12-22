## 2026-12-22 - cli-browser-login: gcli signs in at auth.lambforge.com, without Firebase; the login is one private file

**Feature:** cli-browser-login · **Type:** feat

- `src/services/session.ts` (new) owns the sign-in: a one-time ticket is
  exchanged at `<issuer>/token`, the access token (15 minutes) is renewed 5
  minutes before its end, a lost answer is asked for again at once, a refusal
  is not. `GraphqlClienAPI.getConfig()` reads it for every request.
- The login is one file, `~/.graphql-server/session.json`, mode 0600, replaced
  in one step, with the API address in it. The old `token`, `refresh`, `key`,
  `generation-time`, `url` and `upload-url` files are removed at the next login
  (anybody on the machine could read them).
- A renewal never overwrites a login made meanwhile; tickets go only over https.
- `gcli login`: `--key` is gone, `--issuer` is for a copy of the platform,
  `--ci --token lfk_...` keeps an API key as it is. A ticket that does not work
  leaves the old login. `mcp:start` no longer prints the start of the token.
- The `firebase` package and the `url.parse()` shim of the build are removed.
- **Breaking:** needs the server of graphql-server plan 92 step 4; everybody
  runs `gcli login` once.
- **Test:** `npx jest --coverage=false test/session.spec.ts
  test/browser-login.spec.ts test/mcp-proxy-token.spec.ts`. The session spec
  works in a home folder of its own (`os.homedir` is mocked) and stops if not.
- **Debug:** "Your sign-in has ended": the session was ended in Profile ->
  Active sessions, a new password, 30 unused days, or an old copy of
  `session.json` was put back. "You are not signed in": no or broken file.
- **Verification:** the specs above, typecheck and eslint; the built
  `release/index.js` against a pretend server in a temporary home: browser
  login, renewal and a command. Not yet run against the real page.
