import { Command } from 'commander';

import { lazy } from '~/helpers';

import { createCommand } from './helpers';

export function registerLambdaCommands(program: Command) {
  program
    .command('lambda:list')
    .description('List of all lambdas for project')
    .option(
      '-p, --project <project>',
      'Specify custom token generated from the website',
    )
    .option(
      '-cid, --clusterId <clusterId>',
      'Only lambdas whose environment targets this cluster (empty string for shared-cluster-only; omit for all)',
    )
    .option(
      '-cn, --clusterName <clusterName>',
      "Same as --clusterId but by the cluster's human-readable name (see cluster:list) - resolved to its id before the request; --clusterId wins if both are given",
    )
    .action(lazy(() => import('./list').then((m) => m.default)));

  program
    .command('lambda:get')
    .description('Get lambda by id')
    .option('-l, --lambda <lambda>', 'get by lambda id')
    .option('-n, --name <name>', 'get by lambda name')
    .option('-p, --project <project>', 'get by lambda name')
    .option('-p, --spec <spec>', 'get by lambda name')
    .option(
      '-cid, --clusterId <clusterId>',
      'Disambiguates which lambda to fetch when --name matches more than one across different clusters',
    )
    .option(
      '-cn, --clusterName <clusterName>',
      "Same as --clusterId but by the cluster's human-readable name (see cluster:list); --clusterId wins if both are given",
    )
    .action(lazy(() => import('./get').then((m) => m.default)));

  const createOrUpdateOptions: [string, string][] = [
    ['--name <name>', 'Function name'],
    ['--project <project>', 'Project in which this lambda is defined'],
    ['--env <env>', 'Environment name for function can be NODEJS'],
    [
      '--clusterId <clusterId>',
      "Disambiguation hint: which of the project's clusters --env lives on (see cluster:list); omit for the shared cluster. Only needed once a project has private clusters and a duplicate-named environment across them.",
    ],
    [
      '--clusterName <clusterName>',
      "Same as --clusterId but by the cluster's human-readable name (see cluster:list); --clusterId wins if both are given. Can also be set as `clusterName` in the lambforge.yaml spec's function block.",
    ],
    [
      '--method <method...>',
      'HTTP Methods: GET,POST,PUT,DELETE,HEAD. To mention single method',
    ],

    ['--spec <spec>', 'Spec file yml or json path'],
    [
      '--yes',
      'lambda:create: do not ask when the project comes only from `gcli project:use` (no project in lambforge.yaml) - for CI',
    ],
    [
      '--no-wait',
      'Return once the lambda is saved, without waiting for the build and rollout',
    ],
    [
      '--json',
      'Print the saved lambda as JSON on stdout (progress goes to stderr)',
    ],
    ['--packageJson <packageJson>', 'Define packageJson in string format'],
    ['--package <package>', 'Path to package.json'],
    [
      '--buildBashScript <buildBashScript>',
      'Package build command for builder to run with',
    ],
    ['--script <script>', 'Package build script path'],
    ['--params <params>', 'Array from strings which defines route params'],
    ['--configs <configs...>', 'List of kubernetes config names'],
    ['--secrets <secrets...>', 'List of kubernetes secret names'],
    [
      '--envSecrets <envSecrets...>',
      'List of kubernetes secret names projected into process.env (graphql environment only)',
    ],
    [
      '--bodyLimit <bodyLimit>',
      'Largest request body the lambda accepts, e.g. 20mb (default 10mb, max 100mb)',
    ],
    [
      '--network <network>',
      'Can be private or public meaning exposed to the router or just for private available can be both also --network private --network public',
    ],
    ['--route <route>', 'Lambda route in which will be accessible'],
    ['--code <code>', 'URL or local path for single file source code'],
    ['--file <file>', 'Main lambda file'],
    [
      '--customUploadFileId <customUploadFileId>',
      'Id of a pre-uploaded archive to use as the lambda source',
    ],
    [
      '--federation',
      'Provision this lambda as a GraphQL Federation gateway instead of a regular function',
    ],
    [
      '--subgraphs <subgraphs...>',
      'Lambda names (within the project) to expose as subgraphs of the federation gateway',
    ],
    [
      '--mcp',
      'Provision this lambda as an Apollo MCP Server in front of a federation graph',
    ],
    [
      '--mcpGraph <mcpGraph>',
      'Federation gateway lambda name the MCP server connects to (operations/headers via spec yaml)',
    ],
    [
      '--executorType <executorType>',
      "Executor type for execution; one of 'poolmgr', 'newdeploy'",
    ],
    [
      '--maxCpu <maxCpu>',
      'Maximum CPU to be assigned to pod (In millicore, minimum 1)',
    ],
    [
      '--minCpu <minCpu>',
      'Minimum CPU to be assigned to pod (In millicore, minimum 1)',
    ],
    [
      '--maxMemory <maxMemory>',
      'Maximum memory to be assigned to pod (In megabyte)',
    ],
    [
      '--minMemory <minMemory>',
      'Minimum memory to be assigned to pod (In megabyte)',
    ],
    [
      '--minScale <minScale>',
      'Minimum number of pods (Uses resource inputs to configure HPA)',
    ],
    [
      '--maxScale <maxScale>',
      'Maximum number of pods (Uses resource inputs to configure HPA)',
    ],
    [
      '--targetCpu <targetCpu>',
      'Target average CPU usage percentage across pods for scaling',
    ],
    [
      '--idleTimeout <idleTimeout>',
      'The length of time (in seconds) that a function is idle before pod(s) are eligible for recycling',
    ],
    [
      '--concurrency <concurrency>',
      'Maximum number of pods specialized concurrently to serve requests',
    ],
    [
      '--functionTimeout <functionTimeout>',
      'Maximum time for a request to wait for the response from the function',
    ],
    [
      '--specializationTimeout <specializationTimeout>',
      'Timeout for executor to wait for function pod creation',
    ],
    [
      '--spread <spread>',
      "Where the replicas run (newdeploy): 'machines' = on different machines of the cluster, as evenly as possible; 'none' = the scheduler decides",
    ],
    [
      '--spreadStrict <spreadStrict>',
      "With --spread machines: 'true' = a replica waits rather than share a machine; 'false' (default) = prefer different machines, never block a scale-up",
    ],
    [
      '--scaleUpDelaySeconds <seconds>',
      'newdeploy: how long the CPU must stay above --targetCpu before a replica is added (0-600, default 30)',
    ],
    [
      '--sleepSchedule <name>',
      "The project's sleep schedule this lambda follows (see sleep-schedule:list); outside its hours it scales to 0. '' = always on. newdeploy with minScale >= 1 only",
    ],
  ];

  createCommand('lambda:create')(createOrUpdateOptions)(program).action(
    lazy(() => import('./create').then((m) => m.default)),
  );

  createCommand('lambda:update')(createOrUpdateOptions)(program).action(
    lazy(() => import('./update').then((m) => m.default)),
  );

  program
    .command('lambda:delete')
    .description('Get lambda by id')
    .option('-n, --name <name>', 'get by lambda name')
    .option('-p, --project <project>', 'get by lambda name')
    .option('-s, --spec <spec>', 'get by lambda name')
    .option(
      '-e, --env <env>',
      'disambiguates which lambda to delete when --name matches more than one across environments/clusters',
    )
    .option(
      '-cid, --clusterId <clusterId>',
      'disambiguates which lambda to delete when --name matches more than one across different clusters',
    )
    .option(
      '-cn, --clusterName <clusterName>',
      "Same as --clusterId but by the cluster's human-readable name (see cluster:list); --clusterId wins if both are given",
    )
    .action(lazy(() => import('./delete').then((m) => m.default)));

  program
    .command('lambda:log')
    .alias('lambda:logs')
    .description(
      "A lambda's runtime logs (kept 14 days), oldest first; -f follows new lines",
    )
    .option('-l, --lambda <lambda>', 'get by lambda id')
    .option('-n, --name <name>', 'get by lambda name')
    .option('-p, --project <project>', 'the project of --name')
    .option('-s, --spec <spec>', 'take the name from this lambforge.yaml')
    .option('-f, --follow', 'keep printing new lines (every 3 s)')
    .option(
      '--since <since>',
      'how far back: 15m, 1h (default), 24h, 7d or an ISO time',
    )
    .option('--level <level>', 'minimum level: debug, info, warn, error')
    .option('-g, --grep <text>', 'only lines containing this text')
    .option('--limit <limit>', 'lines to print first (default 200, max 1000)')
    .option(
      '-cid, --clusterId <clusterId>',
      'disambiguates which lambda to fetch logs for when --name matches more than one across different clusters',
    )
    .option(
      '-cn, --clusterName <clusterName>',
      "Same as --clusterId but by the cluster's human-readable name (see cluster:list); --clusterId wins if both are given",
    )
    .action(lazy(() => import('./logs').then((m) => m.default)));

  program
    .command('lambda:build:log')
    .description('Get build log')
    .option('-l, --lambda <lambda>', 'get by lambda id')
    .option('-n, --name <name>', 'get by lambda name')
    .option('-p, --project <project>', 'get by lambda project')
    .option('-s, --spec <spec>', 'use configuration')
    .option(
      '-cid, --clusterId <clusterId>',
      'disambiguates which lambda to fetch build logs for when --name matches more than one across different clusters',
    )
    .option(
      '-cn, --clusterName <clusterName>',
      "Same as --clusterId but by the cluster's human-readable name (see cluster:list); --clusterId wins if both are given",
    )
    .action(lazy(() => import('./logs-builder').then((m) => m.default)));

  program
    .command('lambda:test')
    .description('Test lambda')
    .option('-l, --lambda <lambda>', 'get by lambda id')
    .option('-n, --name <name>', 'get by lambda name')
    .option('-p, --project <project>', 'get by lambda name')
    .option('-s, --spec <spec>', 'get by lambda name')
    .option('-qp, --queryParams <queryParams>', 'Adds query params to request')
    .option('-pp, --pathParams <pathParams>', 'Adds query params to request')
    .option('-b, --body <body>', 'Add body to request')
    .option(
      '-m, --method <method>',
      'HTTP Methods: GET,POST,PUT,DELETE,HEAD. To mention single method',
    )
    .action(lazy(() => import('./test').then((m) => m.default)));

  createCommand('lambda:package')(createOrUpdateOptions)(program).action(
    lazy(() => import('./package').then((m) => m.default)),
  );
}
