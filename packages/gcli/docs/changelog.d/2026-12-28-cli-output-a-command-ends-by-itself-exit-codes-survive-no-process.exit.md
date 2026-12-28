## 2026-12-28 - cli-output: a command ends by itself: exit codes survive, no process.exit after a request

**Feature:** cli-output · **Type:** fix

- `lazy()` ends a command through `endCommand` (`src/end.ts`): it sets the exit code and lets node finish, with a cut-off after one second, instead of `process.exit` right after a request (Node 24 on Windows aborts there with `UV_HANDLE_CLOSING`). This also makes `gcli validate` (1 on errors) and `gcli plan --exit-code` (1 / 2) return their codes: they were overwritten with 0, so a CI step that passed by mistake can fail now. A failed first build says that the lambda exists and `gcli lambda:update` is next. The build log hint names the real command, `lambda:build:log` (it said `lambda:logs-builder`, which does not exist)
- **Test:** `npx jest --coverage=false test/end.spec.ts test/lambda-create-messages.spec.ts`; `gcli validate` on a file with a wrong type exits 1
- **Debug:** a command that ends a second late left a socket, timer or child open: `process.getActiveResourcesInfo()` names it
- **Verification:** gcli suite: all pass (3 workers), tsc and eslint clean. Not run on Windows. Before / after on Linux: validate, --help, project:list, lambda:list have the same output size and no added second.
