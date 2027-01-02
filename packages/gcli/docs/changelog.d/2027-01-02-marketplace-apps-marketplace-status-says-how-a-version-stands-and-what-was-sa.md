## 2027-01-02 - marketplace-apps: marketplace:status says how a version stands and what was said about it

**Feature:** marketplace-apps · **Type:** feat

- `marketplace:status` shows the state the server keeps (waiting, changes asked, for everybody, rejected, replaced) instead of guessing it from `approved` and `waiting`, which the server no longer has
- Under the table: the conversation about the newest version of each app, and why an app is withdrawn or stopped. `--json` has `state`, `appState`, `appReason` and `notes` as the server gives them
- Answering stays in the dashboard: the server takes it from a person, not from a key
- **Test:** `npx jest --coverage=false test/marketplace.spec.ts`; `gcli marketplace:status -p <the project that publishes>`
- **Debug:** `Cannot query field "state"` = the server is older than this gcli; `Cannot query field "approved"` = this gcli is older than the server
- **Verification:** gcli suite: 475 pass, tsc and eslint clean. Not run against the platform
