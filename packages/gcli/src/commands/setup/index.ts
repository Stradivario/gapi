import { Command, Option } from 'commander';

import { lazy } from '~/helpers';

export function registerSetupCommands(program: Command) {
  program
    .command('setup')
    .description(
      'Everything Claude Code needs for Lambforge: installs or updates gcli, saves the skill files, connects the MCP server and signs you in. Run it again to update',
    )
    .option(
      '--claude-dir <dir>',
      'The folder of Claude Code (default: the one it uses, ~/.claude)',
    )
    .option('--no-gcli', 'Do not install or update gcli')
    .option('--no-skill', 'Do not save the skill files')
    .option('--no-mcp', 'Do not connect the MCP server')
    .option('--no-login', 'Do not sign in')
    .option('--no-browser', 'Only print the login link, do not open a browser')
    .addOption(
      new Option(
        '--from <package>',
        'Install gcli from here instead of npm (tests: a packed .tgz)',
      ).hideHelp(),
    )
    .action(lazy(() => import('./setup').then((m) => m.default)));
}
