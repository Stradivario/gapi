## 2026-12-28 - project-guard: lambda:create without a terminal names both ways on

**Feature:** project-guard · **Type:** fix

- `lambda:create` off a terminal, with the project only from `gcli project:use`, still stops on purpose; the message now says to pin the project in the root `lambforge.yaml` or to pass `--yes` (`ui.confirm` takes the way on as text)
- **Test:** `npx jest --coverage=false test/lambda-create-messages.spec.ts`
- **Debug:** the `Project:` line of the command names where the project came from
- **Verification:** gcli suite: all pass (3 workers), tsc and eslint clean. Not run on Windows.
