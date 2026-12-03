## 2026-12-03 - cli-browser-login: No DEP0169 url.parse() deprecation warning on gcli login

**Feature:** cli-browser-login · **Type:** feat

- `gcli login` (and anything else that signs in) printed Node's DEP0169
  warning: firebase 7's Node build installs the old `xmlhttprequest`
  polyfill, which calls `url.parse()` on every Firebase Auth request
  (form-data's `submit(url)` is the other caller). `build.js` now points
  only those two packages' `require('url')` at `src/shims/legacy-url.ts`:
  Node's `url` with `parse()` rebuilt on the WHATWG `URL` API, same legacy
  object shape (relative URLs included). No dependency upgrade.
- **Test:** `npm run esbuild`, then `grep -n "Url.parse" release/index.js`
  shows the calls resolve to `src/shims/legacy-url.ts`; `gcli login`
  prints no DeprecationWarning. To prove it: bundle `xmlhttprequest` with
  and without the plugin and run a request under
  `node --throw-deprecation` - only the plain build throws DEP0169.
- **Debug:** a DEP0169 again = a new dependency calls `url.parse()`: run
  with `node --trace-deprecation release/index.js <cmd>`, find the
  package, add it to `LEGACY_URL_IMPORTERS` in `build.js`.
- **Verification:** plain bundle throws DEP0169 under
  `--throw-deprecation`, shimmed bundle completes a real HTTPS request
  with no warning; shim output equals `url.parse()` for absolute (auth,
  port, query, hash), plain and relative URLs; jest 37 suites / 291 tests,
  tsc, eslint clean; `gcli --version` runs under `--throw-deprecation`.
