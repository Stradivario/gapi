## 2026-12-28 - setup-command: one command sets up Claude Code on Linux, macOS and Windows

**Feature:** setup-command · **Type:** feat

- `npx -y @gapi/gcli@latest setup` installs or updates gcli, saves the skill files, connects the MCP server and signs in; run again it updates, and what is already good is no error
- `--claude-dir` chooses the folder of Claude Code; `--no-gcli`, `--no-skill`, `--no-mcp`, `--no-login` leave a part out
- `engines.node` is `>=22`, as the docs say
- New workflow `setup.yml`: the command for real on the three systems with Node 22 and 24
- **Test:** `npx jest --coverage=false test/setup-command.spec.ts`; for real `node test/setup.e2e.mjs <packed .tgz>` with `HOME` and `NPM_CONFIG_PREFIX` set to empty folders
- **Debug:** each part prints its own line and the reason; `claude mcp list`, `npm prefix -g`
- **Verification:** gcli suite: 447 pass, tsc and eslint clean; `setup.yml` passes on Linux and Windows (Node 22 and 24) and on macOS (Node 22). The approval in the browser needs a person and was not run there.
