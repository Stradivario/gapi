## 2026-12-06 - agent-commands: agent:skill:push/pull (SKILL.md), --knowledge, agent:knowledge:* (push = sync from files)

**Feature:** agent-commands · **Type:** feat

- `agent:skill:push <SKILL.md | folder>...` / `agent:skill:pull <skill> [target]`
  (plan 52 S3): skills as SKILL.md files (front matter + instructions),
  matched by name; only changed fields are sent. `skill-files.ts`.
- `--knowledge <collection>` on `agent:skill:create/update`.
- `agent:knowledge:list|create|delete|items|push|search|set`
  (`knowledge.ts`); `push` makes items from markdown sections, JSON and
  text files (`knowledge-files.ts`) and calls `syncKnowledgeItems` - the
  collection ends equal to the files, unchanged items cost nothing, so it
  runs in CI with a token with `knowledge:write`.
- `agent:key:create --scope` help lists `skills:manage`, `knowledge:manage`.
- **Test:** `npx jest test/agent-knowledge-commands.spec.ts test/agent-skill-commands.spec.ts`.
- **Debug:** a push refused for an unknown collection -> add `--create`;
  "titles must be unique" -> two items made the same title (two files with
  equal headings get "(2)"; a JSON file must use unique titles);
  `--dry-run` shows the items without sending.
- **Verification:** 11 + 4 specs pass; tsc + eslint clean (except the known
  zod resolution in the worktree); build ok, README-CLI regenerated;
  chunking the Accountant's docs/legal gives 21 items, max 6.8 KB, tables
  compacted; live sync through graphql-server checked with the same
  operations (see graphql-server project-knowledge fragment).
