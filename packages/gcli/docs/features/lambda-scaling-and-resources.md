# lambda-scaling-and-resources (slice)

Canonical doc: `graphql-server-lambdas/docs/features/lambda-scaling-and-resources.md`.

This repo's part:
- `scaleOptions.scaleUpDelaySeconds` (2026-11-30) - how long the CPU must stay above `targetCpu`
  before a replica is added (0-600 s, default 30). Validated by the lambforge.yaml schema
  (gcli `src/schema/lambforge.schema.json`, gql-fission `src/schemas/lambforge.json` - keep both in
  sync); gcli sends it from the spec or `--scaleUpDelaySeconds`, only when set.
