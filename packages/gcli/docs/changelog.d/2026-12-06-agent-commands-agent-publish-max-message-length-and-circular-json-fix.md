## 2026-12-06 - agent-commands: agent:publish --max-message-length; agent:publish no longer crashes with "Converting circular structure to JSON"

**Feature:** agent-commands · **Type:** fix

- Crash: commander calls an action as (agent, options, command), and
  `publish`'s third parameter (`published = true`) received the Command
  object, which went into the `updateAgentEmbed` variables - circular, so
  every `gcli agent:publish` threw. Now the parameter is `publishedFlag:
  unknown` and only an explicit `false` (agent:unpublish) unpublishes.
- `--max-message-length <n>` -> `embed.maxMessageLength` (graphql-server:
  the visitor message limit = min(agent, plan `maxAgentMessageLength`, the
  model's context window); more than the plan is refused).
- **Test:** `npx jest test/agent-commands.spec.ts` (a circular object as the
  third argument: the request carries `published: true` and serializes).
- **Debug:** "Converting circular structure to JSON" from another command =
  the same pattern - an action whose extra parameter receives the Command.
- **Verification:** `test/agent-commands.spec.ts` passed; released with gcli
  1.8.303 on 2026-12-06. (Line added afterwards: the fragment was committed
  without it.)
