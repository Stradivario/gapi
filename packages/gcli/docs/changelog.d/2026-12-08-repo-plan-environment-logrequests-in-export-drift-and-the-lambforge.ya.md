## 2026-12-08 - repo-plan: environment logRequests in export, drift and the lambforge.yaml schema

**Feature:** repo-plan · **Type:** feat

- The platform's new environment setting "Line for every request"
  (`logRequests`, 2026-12-08) is handled:
  - `repo:export` writes it;
  - `repo:drift` compares it;
  - the environment fragment reads it.
- `src/schema/lambforge.schema.json` lists `environment.logRequestId` (it
  was missing) and `environment.logRequests`, both booleans. A yaml that
  sets them now validates.
- The runtimes print the lines from `rxdi/fission-nodejs-graphql:0.0.107`,
  `fission-node:0.0.22`, `fission-nodejs-static:0.0.9`,
  `fission-nodejs-graphql-mcp:0.0.11` and
  `fission-nodejs-graphql-federation:0.0.7`.
- **Test:** `npx jest` (320 pass).
- **Debug:** a drift on `logRequests` that never settles = an API older
  than graphql-server-lambdas 4094485 (it does not return the field).
- **Verification:** jest 320/320, tsc clean; the schema JSON parses.
