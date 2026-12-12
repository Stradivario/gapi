## 2026-12-12 - repo-plan: schema: rabbitmq.storage enabled and size

**Feature:** repo-plan · **Type:** fix

- `src/schema/lambforge.schema.json` now describes `rabbitmq.storage`
  (`enabled` boolean, `size` X_SMALL..X_LARGE). gcli reads both fields
  (`load-spec.ts`), but the schema only said "object", so editors offered
  nothing. The workspace editor's model in gql-fission
  (`lambforge-yaml.ts`) was diffed against this schema and both now have
  the same keys. The public copy at gql-fission `src/schemas/lambforge.json`
  is synced.
- **Test:** `npx jest --coverage=false test/repo-plan.spec.ts`.
- **Debug:** to find drift between the three copies, diff the key paths of
  this schema and gql-fission `LAMBFORGE_SCHEMA` (see that repo's
  project-guard fragment of 2026-12-12).
- **Verification:** the repo specs pass and the file parses as JSON.
