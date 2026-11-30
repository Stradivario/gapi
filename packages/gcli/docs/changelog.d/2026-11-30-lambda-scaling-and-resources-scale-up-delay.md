## 2026-11-30 - lambda-scaling-and-resources: scaleOptions.scaleUpDelaySeconds: per-lambda scale-up delay

**Feature:** lambda-scaling-and-resources · **Type:** feat

- `lambforge.yaml` `scaleOptions.scaleUpDelaySeconds` (schema: integer 0-600) and the flag
  `--scaleUpDelaySeconds` on lambda:create / lambda:update; sent only when set
  (`scaleUpDelayOption`, helpers/spread.ts), so older APIs keep working. Not read back by repo:export /
  drift (the API does not store it).
- **Test:** `npx jest --coverage=false test/lambda-spread.spec.ts`.
- **Debug:** "scaleUpDelaySeconds must be a whole number of seconds from 0 to 600" = bad value.
- **Verification:** 291/291 tests, tsc + eslint clean.
