import { Command } from 'commander';

import { lazy } from '~/helpers';

export function registerAuthCommands(program: Command) {
  program
    .command('login')
    .description(
      'Log in. Without --token: prints a link, opens your browser and waits for you to approve it on lambforge.com',
    )
    .option('--no-browser', 'Only print the login link, do not open a browser')
    .option('-uu, --uploadUrl <key>', 'Specify upload server')
    .option('-ci, --ci', 'For CI/CD: --token is an API key (lfk_...)')
    .option(
      '-t, --token <token>',
      'The one-time code from Profile -> CLI, or with --ci an API key',
    )
    .option('--issuer <url>', 'Who signs in for your own copy of Lambforge')
    .option('-u, --url <url>', 'Specify api url')
    .action(lazy(() => import('./login').then((m) => m.default)));
}
