## 2026-12-18 - function-egress: lambforge.yaml function.egress / egressAllow - internet-only outbound traffic per lambda

**Feature:** function-egress · **Type:** feat

- `src/schema/lambforge.schema.json`: `function.egress` (`all` | `internet`) and `function.egressAllow` (`router`, `redis`, `nats`, `rabbitmq`, `mongodb`, `falkordb`).
- `lambdaPayload` sends them only when the file sets them (missing keeps the lambda's current value; works against an API without the fields). `plan` / `apply` compare them (`drift.ts`), `export` writes them, `listLambdasForPlan` reads them.
- README: "Outbound traffic" under the unified configuration.
- Needs graphql-server-lambdas with feature function-egress deployed before a file uses the keys (an older API refuses the unknown input fields).
- **Test:** `npx jest test/repo-plan.spec.ts` - schema accepts / refuses, drift, export round trip.
- **Debug:** `gcli repo:plan` shows `egress` / `egressAllow` changes; the cluster side: `kubectl -n <project> get networkpolicy -l lambforge.com/egress-function`.
- **Verification:** full gcli jest 49 suites / 395 tests, tsc, eslint clean.
