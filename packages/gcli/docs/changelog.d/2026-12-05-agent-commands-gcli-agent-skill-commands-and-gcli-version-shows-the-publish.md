## 2026-12-05 - agent-commands: gcli agent:skill:* commands and gcli --version shows the published version

**Feature:** agent-commands · **Type:** feat

- New `gcli agent:skill:list | create | update | delete | set`
  (`src/commands/agent/skills.ts`, operations in
  `src/services/agents-api.ts`): manage project skills (graphql-server plan
  52) and set an agent's skills by name with `name:always` / `name:auto`
  (resolved to ids; `set` replaces the list, `--no-project-skills` leaves
  out the project defaults). Before, skills could be managed only in the
  dashboard.
- `gcli --version` printed the previous version (1.8.301 said 1.8.300): the
  version is baked in at build time and the gapi Publish workflow builds
  before `npm version patch`. `package.json` now has `prepublishOnly: npm
  run build`, so the bundle is rebuilt after the bump, right before
  `npm publish`. Noted in the gcli-command skill.
- `README-CLI.md` regenerated (it was also missing earlier commands).
- **Test:** `npx jest --coverage=false test/agent-skill-commands.spec.ts
  test/agent-commands.spec.ts`; `node release/index.js agent:skill:set
  --help`. After the next release: `gcli --version` equals the npm version.
- **Debug:** a skill command refused by the server = skills are off for the
  plan (admin entitlement) or the user is not a project member; "No skill
  ..." = the name is not in `agent:skill:list`.
- **Verification:** 9/9 agent specs pass; tsc and eslint clean; built
  bundle prints 1.8.301 and lists the 5 new commands (release/index.js
  restored afterwards). The prepublishOnly step runs on the next release.
