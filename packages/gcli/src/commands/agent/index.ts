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
      'agents:session and/or agents:manage (repeat)',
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
    .command('agent:key:revoke <id>')
    .description('Revoke an agent key')
    .option('--revoke-sessions', 'also end the sessions it created')
    .action(lazy(() => import('./keys').then((m) => m.revokeKey)));
}
