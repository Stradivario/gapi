import { Command } from 'commander';

import { lazy } from '~/helpers';

import { collect } from '../agent/shared';

/** Project API keys - the CI/CD tokens, now `lfk_` keys (graphql-server plan 68). */
export function registerTokenCommands(program: Command) {
  program
    .command('token:list')
    .description(
      "List the project's API keys and older CI/CD tokens: kind (api key lfk_ / legacy token), scopes, lambda and agent limits, status",
    )
    .option('-p, --project <project>')
    .option('--json', 'Print as JSON')
    .action(lazy(() => import('./tokens').then((m) => m.listTokens)));

  program
    .command('token:create <name>')
    .description(
      'Create a project API key (lfk_) for CI/CD or your server - needs --scope or --all-deploy; the key is printed once. E.g. token:create billing-export --scope billing:read',
    )
    .option('-p, --project <project>')
    .option(
      '--scope <id>',
      'a permission (repeat or comma-separate; gcli token:scopes lists them)',
      collect,
    )
    .option(
      '--lambda <name>',
      'limit lambda, schedule and queue-trigger permissions to these lambdas (repeat)',
      collect,
    )
    .option(
      '--agent <agent>',
      'limit agent permissions to these agents - id, name or type (repeat)',
      collect,
    )
    .option(
      '--all-deploy',
      'preset for a deploy pipeline: lambda:read, lambda:deploy, lambda:create, environment:read, environment:write (add more with --scope)',
    )
    .option('--json', 'Print the created key (incl. the key) as JSON')
    .action(lazy(() => import('./tokens').then((m) => m.createToken)));

  program
    .command('token:update <id>')
    .description(
      "Change an API key's name or permissions - the key stays the same, the next call has the new rights. <id> = id or name. E.g. token:update mathira-server --add-scope billing:read",
    )
    .option('-p, --project <project>')
    .option('--name <name>', 'a new name')
    .option('--scope <id>', 'the full new permission list (repeat)', collect)
    .option('--add-scope <id>', 'add a permission (repeat)', collect)
    .option('--remove-scope <id>', 'remove a permission (repeat)', collect)
    .option('--lambda <name>', 'the new lambda allow-list (repeat)', collect)
    .option('--all-lambdas', 'remove the lambda limit (all lambdas)')
    .option(
      '--agent <agent>',
      'the new agent allow-list - id, name or type (repeat)',
      collect,
    )
    .option('--all-agents', 'remove the agent limit (all agents)')
    .option('--json', 'Print the updated key as JSON')
    .action(lazy(() => import('./tokens').then((m) => m.updateToken)));

  program
    .command('token:revoke <id>')
    .description(
      'Revoke an API key or CI/CD token (final - every call with it is refused)',
    )
    .option('-p, --project <project>')
    .action(lazy(() => import('./tokens').then((m) => m.revokeToken)));

  program
    .command('token:scopes')
    .description(
      'The permissions an API key can be given, with the commands each one allows',
    )
    .option('--json', 'Print as JSON')
    .action(lazy(() => import('./tokens').then((m) => m.listScopes)));
}
