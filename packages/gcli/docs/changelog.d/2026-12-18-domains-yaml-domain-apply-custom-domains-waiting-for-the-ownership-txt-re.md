## 2026-12-18 - domains-yaml: domain:apply: custom domains waiting for the ownership TXT record are added again (checked at once); unverified explained

**Feature:** domains-yaml · **Type:** feat

- graphql-server-lambdas 2026-12-18 (audit B-10 + N2): a new custom domain
  is `unverified` until its TXT record `_lambforge-challenge.<host>` =
  `lf-verify=<token>` is found (7 days, then `expired`).
- `plan.ts` `domainStep`: a domain in `WAITING_FOR_PROOF` (`unverified`,
  `expired`) counts as missing, so `domain:apply` / every deploy calls
  `addProjectDomain` again - the platform checks the record at once and
  answers with the records (expired: a new value). No new GraphQL fields
  are read, so this gcli works with the old and the new backend.
- `apply.ts` `reportDomain`: an `unverified` domain says to add the TXT
  record printed below it.
- **Test:** `npx jest test/domains-yaml` (7 specs).
- **Debug:** `gcli domain:list` shows the status; `unverified` with the
  record in place = public DNS does not show it yet (the Domains page shows
  the reason).
- **Verification:** domains-yaml spec 7/7, eslint + tsc clean on the
  package.
