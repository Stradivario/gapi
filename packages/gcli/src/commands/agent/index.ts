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
  ).action(lazy(() => import('./agents').then((m) => m.update)));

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
      'Create an agent key: secret (server, lfk_) or publishable (browser, lfp_)',
    )
    .requiredOption('--name <name>')
    .option('-p, --project <project>')
    .option('--kind <kind>', 'secret | publishable', 'secret')
    .option(
      '--scope <scope>',
      'agents:session, agents:manage, skills:manage, knowledge:manage, embeddings:create, usage:read (repeat)',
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
}
