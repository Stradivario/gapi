# Function egress (gcli slice)

**Status:** built 2026-12-18. Feature slug `function-egress`. Canonical doc:
graphql-server-lambdas `docs/features/function-egress.md`.

`lambforge.yaml`:

```yaml
function:
  egress: internet          # all (default) | internet
  egressAllow: ['router']   # router | redis | nats | rabbitmq | mongodb | falkordb
```

`internet` = the function's pods reach DNS and public internet addresses
only; `egressAllow` re-opens named targets inside the cluster.

| Path | What |
|---|---|
| `src/schema/lambforge.schema.json` | `function.egress`, `function.egressAllow` (copied to gql-fission `src/schemas/lambforge.json` + the editor model) |
| `src/commands/lambda/helpers/index.ts` `lambdaPayload` | sent only when the file sets them: missing keeps the lambda's value, and an older API never sees the fields |
| `src/commands/repo/drift.ts` | `plan` / `apply` compare both |
| `src/commands/repo/export.ts` | `export` writes `egress: internet` and a non-empty `egressAllow` |
| `src/services/gql-client.ts` `listLambdasForPlan` | reads them |

No command-line flag: a security setting lives in the file, next to the
code it protects.

**Test:** `npx jest test/repo-plan.spec.ts` (schema, drift, export round
trip).
