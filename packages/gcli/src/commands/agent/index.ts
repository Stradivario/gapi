import { Command } from 'commander';

import { lazy } from '~/helpers';

import { collect } from './shared';

/** Project agents and embedding them on your own site (graphql-server plan 51). */
export function registerAgentCommands(program: Command) {
  const agentFlags = (c: Command) =>
    c
      .option('-p, --project <project>')
      .option('--name <name>')
      .option('--type <type>', 'slug, unique in the project (SUPPORT)')
      .option(
        '--kind <kind>',
        'chat (default) or audio: it turns the sound files sent to it into text',
      )
      .option(
        '--language <code>',
        'audio: the language of the sound, two letters (none = found by the model)',
      )
      .option('--description <text>')
      .option('--instructions <text>')
      .option('--instructions-file <path>', 'read the instructions from a file')
      .option(
        '--tools <names>',
        'tools visitors may use (repeat or comma-separate)',
        collect,
      )
      .option(
        '--mcp <lambda>',
        "one of the project's MCP-server lambdas (name or id)",
      )
      .option('--model <model>')
      .option('--active', 'turn the agent on')
      .option('--no-active', 'turn the agent off')
      .option('--json', 'print the agent as JSON');

  program
    .command('agent:list')
    .description("List the project's agents")
    .option('-p, --project <project>')
    .option('--json')
    .action(lazy(() => import('./agents').then((m) => m.list)));

  agentFlags(
    program.command('agent:create').description('Create an agent'),
  ).action(lazy(() => import('./agents').then((m) => m.create)));

  agentFlags(
    program
      .command('agent:update <agent>')
      .description(
        'Change an agent (by name, type or id) - only the flags given',
      ),
  )
    .option(
      '--fallback-model <model>',
      'used once when the main model fails (none = remove)',
    )
    .option('--live-answer', 'stream the answer text as it is written')
    .option('--no-live-answer', 'send the answer only when it is complete')
    .option(
      '--session-model <model>',
      'a model a session may pick (repeat; replaces the list; none = no choice)',
      collect,
    )
    .action(lazy(() => import('./agents').then((m) => m.update)));

  program
    .command('agent:delete <agent>')
    .description('Delete an agent')
    .option('-p, --project <project>')
    .action(lazy(() => import('./agents').then((m) => m.remove)));

  program
    .command('agent:publish <agent>')
    .description('Let visitors use the agent on your sites (embedding)')
    .option('-p, --project <project>')
    .option('--origin <url>', 'a site that may use it (repeat)', collect)
    .option('--identity <mode>', 'auto | signed | forward')
    .option('--welcome <text>')
    .option(
      '--suggestion <text>',
      'a starter question (repeat)',
      (v: string, p: string[] = []) => [...p, v],
    )
    .option('--show-tool-details', 'show visitors which tools ran')
    .option('--max-messages <n>', 'per conversation (lower than the plan only)')
    .option(
      '--max-message-length <n>',
      'longest visitor message in characters (up to the plan and the model)',
    )
    .option('--retention-days <n>')
    .option('--json')
    .action(lazy(() => import('./agents').then((m) => m.publish)));

  program
    .command('agent:unpublish <agent>')
    .description('Stop visitors from using the agent')
    .option('-p, --project <project>')
    .option('--json')
    .action(
      lazy(() =>
        import('./agents').then(
          (m) => (ref: string, cmd: { project?: string; json?: boolean }) =>
            m.publish(ref, cmd, false),
        ),
      ),
    );

  const skillFlags = (c: Command) =>
    c
      .option('-p, --project <project>')
      .option('--name <name>', 'kebab-case id (default: made from the title)')
      .option('--title <title>')
      .option('--description <text>', 'when to use it (all an auto agent sees)')
      .option('--instructions <text>', 'markdown body')
      .option('--instructions-file <path>', 'read the body from a file')
      .option(
        '--example <question>',
        'an example question (repeat)',
        (v: string, p: string[] = []) => [...p, v],
      )
      .option(
        '--knowledge <collection>',
        'a knowledge collection opened with the skill (repeat)',
        (v: string, p: string[] = []) => [...p, v],
      )
      .option('--project-default', 'add it to every agent of the project')
      .option('--no-project-default', 'only agents that list it')
      .option('--json');

  program
    .command('agent:skill:list')
    .description("List the project's skills (instruction packs agents load)")
    .option('-p, --project <project>')
    .option('--json')
    .action(lazy(() => import('./skills').then((m) => m.listSkills)));

  skillFlags(
    program.command('agent:skill:create').description('Create a skill'),
  ).action(lazy(() => import('./skills').then((m) => m.createSkill)));

  skillFlags(
    program
      .command('agent:skill:update <skill>')
      .description('Change a skill (by name or id) - only the flags given'),
  ).action(lazy(() => import('./skills').then((m) => m.updateSkill)));

  program
    .command('agent:skill:delete <skill>')
    .description('Delete a skill (also removes it from its agents)')
    .option('-p, --project <project>')
    .action(lazy(() => import('./skills').then((m) => m.removeSkill)));

  program
    .command('agent:skill:set <agent>')
    .description(
      "Set an agent's skills - replaces its list (no --skill = none)",
    )
    .option('-p, --project <project>')
    .option(
      '--skill <name[:mode]>',
      'a skill, mode always | auto (default auto); repeat',
      (v: string, p: string[] = []) => [...p, v],
    )
    .option('--project-skills', "also add the project's default skills")
    .option('--no-project-skills', "leave out the project's default skills")
    .action(lazy(() => import('./skills').then((m) => m.setAgentSkills)));

  program
    .command('agent:skill:push <path...>')
    .description(
      'Create or update skills from SKILL.md files (or folders of <name>/SKILL.md), matched by name',
    )
    .option('-p, --project <project>')
    .option('--dry-run', 'show what would change, change nothing')
    .option('--json')
    .action(lazy(() => import('./skills').then((m) => m.pushSkills)));

  program
    .command('agent:skill:pull <skill> [file]')
    .description(
      'Print a skill as SKILL.md, or write it to a .md file / a folder',
    )
    .option('-p, --project <project>')
    .action(lazy(() => import('./skills').then((m) => m.pullSkill)));

  program
    .command('agent:knowledge:list')
    .description(
      "List the project's knowledge collections (default = the project memory)",
    )
    .option('-p, --project <project>')
    .option('--json')
    .action(lazy(() => import('./knowledge').then((m) => m.listCollections)));

  program
    .command('agent:knowledge:create')
    .description('Create a knowledge collection')
    .option('-p, --project <project>')
    .option(
      '--name <name>',
      'kebab-case id, never renamed (default from the title)',
    )
    .option('--title <title>')
    .option('--description <text>')
    .option('--json')
    .action(lazy(() => import('./knowledge').then((m) => m.createCollection)));

  program
    .command('agent:knowledge:delete <collection>')
    .description(
      'Delete a collection and its items (also removed from agents and skills)',
    )
    .option('-p, --project <project>')
    .action(lazy(() => import('./knowledge').then((m) => m.deleteCollection)));

  program
    .command('agent:knowledge:items <collection>')
    .description('List the items of a collection')
    .option('-p, --project <project>')
    .option('--json')
    .action(lazy(() => import('./knowledge').then((m) => m.listItems)));

  program
    .command('agent:knowledge:push <collection> <path...>')
    .description(
      'Sync a collection from files: markdown sections, JSON [{title, text}], text files - only changed items are re-embedded',
    )
    .option('-p, --project <project>')
    .option('--no-prune', 'keep items that are not in the files')
    .option('--create', 'create the collection when it does not exist')
    .option('--title <title>', 'title of a collection made by --create')
    .option(
      '--description <text>',
      'description of a collection made by --create',
    )
    .option('--dry-run', 'show the items, send nothing')
    .option('--json')
    .action(lazy(() => import('./knowledge').then((m) => m.pushKnowledge)));

  program
    .command('agent:knowledge:search <query>')
    .description('Search collections the way an agent would')
    .option('-p, --project <project>')
    .option('--collection <name>', 'a collection to search (repeat)', collect)
    .option('--limit <n>', '1-10, default 5')
    .option('--json')
    .action(lazy(() => import('./knowledge').then((m) => m.searchKnowledge)));

  program
    .command('agent:knowledge:set <agent>')
    .description(
      'Set the collections an agent searches - replaces its list (no --collection = none)',
    )
    .option('-p, --project <project>')
    .option('--collection <name>', 'a collection (repeat)', collect)
    .action(lazy(() => import('./knowledge').then((m) => m.setAgentKnowledge)));

  program
    .command('agent:key:list')
    .description('List the agent keys of the project')
    .option('-p, --project <project>')
    .option('--json')
    .action(lazy(() => import('./keys').then((m) => m.listKeys)));

  program
    .command('agent:key:create')
    .description(
      'Create an agent key: publishable (browser, lfp_) or secret (server, lfk_ - being retired: for servers use gcli token:create, an API key)',
    )
    .requiredOption('--name <name>')
    .option('-p, --project <project>')
    .option('--kind <kind>', 'secret | publishable', 'secret')
    .option(
      '--scope <scope>',
      'agents:session, agents:manage, skills:manage, knowledge:manage, embeddings:create, usage:read, budgets:manage, webhooks:manage (repeat)',
      collect,
    )
    .option(
      '--agent <agent>',
      'limit to these agents (repeat; default all)',
      collect,
    )
    .option(
      '--origin <url>',
      'sites a publishable key works on (repeat)',
      collect,
    )
    .option('--expires <iso>', 'expiry time (ISO 8601)')
    .option('--json')
    .action(lazy(() => import('./keys').then((m) => m.createKey)));

  program
    .command('agent:key:update <id>')
    .description(
      'Change what an existing agent key may do and which agents it may use (the key itself stays the same)',
    )
    .option('-p, --project <project>')
    .option('--name <name>', 'a new name')
    .option('--scope <scope>', 'the full new scope list (repeat)', collect)
    .option(
      '--add-scope <scope>',
      'add a scope, e.g. embeddings:create (repeat)',
      collect,
    )
    .option('--remove-scope <scope>', 'remove a scope (repeat)', collect)
    .option(
      '--agent <agent>',
      'the full new agent list - id, name or type (repeat)',
      collect,
    )
    .option(
      '--add-agent <agent>',
      'let the key use one more agent, e.g. REMINDER_WRITER (repeat)',
      collect,
    )
    .option('--remove-agent <agent>', 'take an agent away (repeat)', collect)
    .option('--all-agents', 'every published agent of the project')
    .option('--json')
    .action(lazy(() => import('./keys').then((m) => m.updateKey)));

  program
    .command('agent:key:revoke <id>')
    .description('Revoke an agent key')
    .option('--revoke-sessions', 'also end the sessions it created')
    .action(lazy(() => import('./keys').then((m) => m.revokeKey)));

  // ------------------------------------------------ plan 67: usage and cost
  program
    .command('agent:usage')
    .description(
      'What the agents cost: a summary and a table by day, model, agent, visitor, conversation or a session tag',
    )
    .option('-p, --project <project>')
    .option('--agent <agent>', 'only this agent (id, name or type)')
    .option('--subject <subject>', 'only this visitor (the session subject)')
    .option('--tag <key=value>', 'only conversations with this session tag')
    .option('--days <n>', 'the last n UTC days (default 30)')
    .option('--from <date>', 'first day (YYYY-MM-DD)')
    .option('--to <date>', 'last day (YYYY-MM-DD)')
    .option(
      '--by <group>',
      'day | model | agent | subject | conversation | tag:<key>',
      'model',
    )
    .option('--fill-days', 'include days without usage (zeros) in --by day')
    .option('--limit <n>', 'conversations shown with --by conversation (1-100)')
    .option('--csv', 'print the CSV (for piping into a file)')
    .option('--json')
    .action(lazy(() => import('./usage').then((m) => m.usage)));

  // ------------------------------------------------------ plan 67: budgets
  program
    .command('agent:budget:list')
    .description('List the spend budgets of the project (visitors, tags)')
    .option('-p, --project <project>')
    .option('--json')
    .action(lazy(() => import('./budgets').then((m) => m.listBudgets)));

  program
    .command('agent:budget:set')
    .description(
      "Set a spend budget (the model's list price, project currency): for every visitor, one visitor or a session tag",
    )
    .option('-p, --project <project>')
    .option('--default', 'every visitor (subject)')
    .option('--subject <subject>', 'one visitor - replaces the default for it')
    .option(
      '--tag <key=value>',
      'one budget shared by every conversation with the tag',
    )
    .option('--daily <amount>', 'per UTC day (none = no limit)')
    .option('--monthly <amount>', 'per month (none = no limit)')
    .option('--json')
    .action(lazy(() => import('./budgets').then((m) => m.setBudget)));

  program
    .command('agent:budget:delete <id>')
    .description('Delete a budget')
    .option('-p, --project <project>')
    .action(lazy(() => import('./budgets').then((m) => m.deleteBudget)));

  program
    .command('agent:budget:status')
    .description('What a visitor / tag has spent and may still spend now')
    .option('-p, --project <project>')
    .option('--subject <subject>')
    .option('--tag <key=value>', 'a session tag (repeat)', collect)
    .option('--json')
    .action(lazy(() => import('./budgets').then((m) => m.budgetStatus)));

  // ----------------------------------------------------- plan 67: webhooks
  program
    .command('agent:webhook:list')
    .description('List the agent webhooks of the project')
    .option('-p, --project <project>')
    .option('--json')
    .action(lazy(() => import('./webhooks').then((m) => m.listWebhooks)));

  program
    .command('agent:webhook:create')
    .description(
      'Send signed POSTs to your server on agent events (the secret is shown once)',
    )
    .option('-p, --project <project>')
    .option('--url <url>', 'public https:// endpoint')
    .option(
      '--event <event>',
      'answer.finished, answer.failed, conversation.started, spend.warning, budget.warning, budget.reached, webhook.test (repeat)',
      collect,
    )
    .option(
      '--agent <agent>',
      'only these agents (repeat; default all)',
      collect,
    )
    .option('--include-text', 'put the answer text into answer.finished')
    .option('--name <name>', 'default: the URL host')
    .option('--json')
    .action(lazy(() => import('./webhooks').then((m) => m.createWebhook)));

  program
    .command('agent:webhook:update <id>')
    .description('Change a webhook - only the flags given')
    .option('-p, --project <project>')
    .option('--url <url>')
    .option('--event <event>', 'the full new event list (repeat)', collect)
    .option('--agent <agent>', 'the full new agent list (repeat)', collect)
    .option('--include-text', 'put the answer text into answer.finished')
    .option('--no-include-text', 'leave the answer text out')
    .option('--name <name>')
    .option('--active', 'turn it on (also after it was turned off by failures)')
    .option('--no-active', 'turn it off')
    .option('--json')
    .action(lazy(() => import('./webhooks').then((m) => m.updateWebhook)));

  program
    .command('agent:webhook:delete <id>')
    .description('Delete a webhook')
    .option('-p, --project <project>')
    .action(lazy(() => import('./webhooks').then((m) => m.deleteWebhook)));

  program
    .command('agent:webhook:rotate <id>')
    .description('A new signing secret (shown once; the old one stops working)')
    .option('-p, --project <project>')
    .option('--json')
    .action(lazy(() => import('./webhooks').then((m) => m.rotateWebhook)));

  program
    .command('agent:webhook:test <id>')
    .description('Send a webhook.test event')
    .option('-p, --project <project>')
    .option('--json')
    .action(lazy(() => import('./webhooks').then((m) => m.testWebhook)));

  program
    .command('agent:webhook:deliveries [id]')
    .description('Recent deliveries (of one webhook, or all), newest first')
    .option('-p, --project <project>')
    .option('--limit <n>', '1-100')
    .option('--after <cursor>', 'the next page')
    .option('--json')
    .action(lazy(() => import('./webhooks').then((m) => m.listDeliveries)));

  program
    .command('agent:webhook:redeliver <deliveryId>')
    .description('Send a delivery again')
    .option('-p, --project <project>')
    .option('--json')
    .action(lazy(() => import('./webhooks').then((m) => m.redeliver)));

  // ------------------------- plan 67: instruction versions + experiments
  program
    .command('agent:versions <agent>')
    .description("List an agent's instruction versions (the last 20)")
    .option('-p, --project <project>')
    .option('--show <version>', 'print the instructions of one version')
    .option('--json')
    .action(lazy(() => import('./versions').then((m) => m.listVersions)));

  program
    .command('agent:restore <agent> <version>')
    .description(
      'Use the instructions of an earlier version again (saved as a new version)',
    )
    .option('-p, --project <project>')
    .option('--note <text>', 'why')
    .option('--json')
    .action(lazy(() => import('./versions').then((m) => m.restore)));

  program
    .command('agent:experiment <agent>')
    .description(
      'A/B test instructions: --version-b <n> --split <percent to B>, or --stop',
    )
    .option('-p, --project <project>')
    .option('--version-b <n>', 'the instruction version to compare')
    .option('--split <percent>', '1-99 % of new conversations on version B')
    .option('--stop', 'end the experiment')
    .option('--json')
    .action(lazy(() => import('./versions').then((m) => m.experiment)));

  program
    .command('agent:experiment:results <agent>')
    .description(
      'Per version: conversations, answers, cost per answer, satisfaction',
    )
    .option('-p, --project <project>')
    .option('--days <n>', 'the last n days (default: since it started)')
    .option('--json')
    .action(lazy(() => import('./versions').then((m) => m.experimentResults)));

  // ---------------------------------------------------- plan 67: agent:init
  program
    .command('agent:init')
    .description(
      'Set up a project for an agent: a project API key (lfk_, agents:session + usage:read, only this agent) in .env as LAMBFORGE_API_KEY, session + usage routes with @lambforge/sdk, the browser snippet',
    )
    .option('-p, --project <project>')
    .option(
      '--agent <agent>',
      'the agent (needed when the project has more than one)',
    )
    .option(
      '--framework <framework>',
      'express | next | fastify | node',
      'node',
    )
    .option('--dir <dir>', 'the app folder (default: here)')
    .option('--new-key', 'create a key even when .env has LAMBFORGE_API_KEY')
    .option('-y, --yes', 'add .env to .gitignore without asking')
    .action(lazy(() => import('./init').then((m) => m.init)));
}
