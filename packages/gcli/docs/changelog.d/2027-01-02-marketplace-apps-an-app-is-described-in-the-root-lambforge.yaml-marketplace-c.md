## 2027-01-02 - marketplace-apps: an app is described in the root lambforge.yaml; marketplace:check, submit and status

**Feature:** marketplace-apps · **Type:** feat

- `marketplace:` in `src/schema/lambforge.schema.json`, with a description of every key: the same object the server takes, which Meet and Home kept in `marketplace.json` until now
- `gcli marketplace:check` (no request, no sign-in), `marketplace:submit --try <project>` (check, then `proposeMarketplaceApp`), `marketplace:status` (`marketplaceAppReleases`). No command approves or declines
- `manifestProblem` is copied from graphql-server-lambdas `src/app/marketplace-apps/manifest.ts` and has to follow it
- `gcli validate` warns about `marketplace:` that is not at the root of the repository
- The published copy of the schema (gql-fission `src/schemas/lambforge.json`) has to follow
- **Test:** `npx jest --coverage=false test/marketplace.spec.ts`; `gcli marketplace:check` in the Meet and Home repositories
- **Debug:** the place of each mistake is printed (`marketplace.lambdas[2].from`); `docs/features/marketplace-apps.md` has the answers of the server
- **Verification:** gcli suite: 475 pass, tsc and eslint clean. `manifestProblem` and the server's gave the same answer for 40 000 changed copies of the Meet and Home apps. Sending a version and the status were not run against the platform
