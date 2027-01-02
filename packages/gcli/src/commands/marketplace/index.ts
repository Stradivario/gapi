import { Command } from 'commander';

import { lazy } from '~/helpers';

const DECISION =
  '\nWhether everybody can install it is decided by a person at Lambforge, in the dashboard. No command approves or rejects a version.';

/** An app for the marketplace (feature marketplace-apps): `marketplace:` of
    the lambforge.yaml at the root of a repository. */
export function registerMarketplaceCommands(program: Command) {
  program
    .command('marketplace:check [path]')
    .description(
      'Check the app under marketplace: in the lambforge.yaml at the root of the repository, before anything is sent. Needs no sign-in',
    )
    .action(lazy(() => import('./check').then((m) => m.default)));

  program
    .command('marketplace:submit [path]')
    .description(
      'Check the app, then send it as a new version, with the lambdas that run in its project now (deploy first). Only the --try project can install it until a person approves it. A version that was sent never changes',
    )
    .requiredOption(
      '--try <project>',
      'Id of the project it can be installed in to try it',
    )
    .option('-p, --project <project>', 'The project that publishes the app')
    .addHelpText('after', DECISION)
    .action(lazy(() => import('./submit').then((m) => m.default)));

  program
    .command('marketplace:status')
    .description(
      'The versions a project has sent, how each stands, where it can be tried, and what Lambforge said about the newest',
    )
    .option('-p, --project <project>', 'The project that publishes the app')
    .option('--json', 'Machine-readable output')
    .addHelpText('after', DECISION)
    .action(lazy(() => import('./status').then((m) => m.default)));
}
