import { Command } from 'commander';

import { lazy } from '~/helpers';

export function registerClusterCommands(program: Command) {
  program
    .command('cluster:create')
    .description(
      'Provision a private Talos cluster, or with --virtual a virtual cluster, for a project (runs in the background; use --wait to block)',
    )
    .option('-p, --project <project>')
    .option('-spec, --spec <spec>')
    .option('-n, --name <name>')
    .option('--imageId <imageId>', 'hcloud Talos snapshot id')
    .option('--serverType <serverType>')
    .option('-l, --location <location>')
    .option('--workers <workers>', 'Worker count (ignored when --singleNode)')
    .option('--singleNode', 'Control plane carries the workload too')
    .option(
      '--virtual',
      'A virtual cluster (own Kubernetes API + the Lambforge runtime, no servers, ~2 minutes) instead of a private Talos cluster',
    )
    .option(
      '--host <host>',
      'With --virtual: name of a private cluster of this project to run on (default: the shared cluster)',
    )
    .option(
      '--dedicated-lb',
      'With --virtual: give its router its own load balancer IP (billed per hour); without it lambdas are served on the platform subdomain',
    )
    .option(
      '--high-availability',
      'Runtime control plane in 3 copies spread across machines (executor, router, builder, webhook, controllers)',
    )
    .option(
      '--no-reserve-resources',
      'Do not reserve CPU/memory for the runtime control plane (default: the recommended reservations)',
    )
    .option(
      '--no-system-priority',
      'Do not give the runtime control plane priority over lambda pods (default: it has it)',
    )
    .option('--wait', 'Block until the cluster is ready (or errors)')
    .action(lazy(() => import('./create').then((m) => m.default)));

  program
    .command('cluster:apply')
    .description(
      'Make a private cluster match the `cluster:` section of lambforge.yaml: creates it if missing, then applies topology, workers, control planes, load balancer and autoscaling',
    )
    .option('-p, --project <project>')
    .option(
      '-spec, --spec <spec>',
      'Spec file (default: lambforge.yaml / cluster.yaml)',
    )
    .option('--dry-run', 'Print the plan, change nothing')
    .option(
      '--yes',
      'Also apply steps that remove capacity or the load balancer IP',
    )
    .action(lazy(() => import('./apply').then((m) => m.default)));

  program
    .command('cluster:list')
    .description(
      'List every private cluster this project has (it may have several - dev/stage/prod, ...)',
    )
    .option('-p, --project <project>')
    .action(lazy(() => import('./list').then((m) => m.default)));

  program
    .command('cluster:teardown')
    .description(
      "Tear down one of a project's clusters (runs in the background - use --wait to block)",
    )
    .option('-p, --project <project>')
    .option('-c, --cluster <cluster>', 'Cluster id (see cluster:list)')
    .option('--wait', 'Block until the cluster is gone (or errors)')
    .action(lazy(() => import('./teardown').then((m) => m.default)));

  program
    .command('cluster:kubeconfig')
    .description(
      "Print (or save) a cluster's raw kubeconfig YAML - only available once it's 'ready'",
    )
    .option('-p, --project <project>')
    .option('-c, --cluster <cluster>', 'Cluster id (see cluster:list)')
    .option('-o, --output <output>', 'Write to this file instead of stdout')
    .action(lazy(() => import('./kubeconfig').then((m) => m.default)));

  /* Scaling, topology, load balancer and health - the same operations as
     the dashboard's cluster page (cluster-provisioner). Mutations start a
     background job; --wait blocks until the cluster settles. */
  const target = (cmd: Command) =>
    cmd
      .option('-p, --project <project>')
      .option('-c, --cluster <cluster>', 'Cluster id (see cluster:list)')
      .option(
        '--clusterName <clusterName>',
        'Cluster name instead of --cluster',
      );

  target(
    program
      .command('cluster:status')
      .description(
        "Every cluster's status, agent, nodes, CPU/memory load, autoscaling and open issues (or one with --cluster)",
      ),
  )
    .option('--json', 'Machine-readable output')
    .action(lazy(() => import('./status').then((m) => m.default)));

  /* Self-managed machines (feature self-managed-nodes): your own computer
     joins a Lambforge Talos cluster as an extra worker over KubeSpan. */
  target(
    program
      .command('cluster:attach')
      .description(
        'Attach a machine you own (booted from the Talos ISO, on this network) to a Talos cluster as an extra worker - its install disk is WIPED',
      ),
  )
    .option('--node-ip <nodeIp>', "The machine's address on your network")
    .option('-n, --name <name>', 'Machine name = hostname, e.g. home-1')
    .option('--pool <pool>', 'Pool label lambforge.io/pool (default "default")')
    .option(
      '--reserved',
      'Only workloads that tolerate the pool run there (default: plain extra capacity)',
    )
    .option('--disk <disk>', 'Install disk, e.g. /dev/nvme0n1 (WIPED)')
    .option(
      '--storage',
      'The machine also carries volumes on its own disk (default: lambdas only)',
    )
    .option('--yes', 'Do not ask before wiping the disk')
    .option('--no-wait', 'Do not wait for the machine to join')
    .option('--timeout <minutes>', 'How long to wait for the join (default 10)')
    .action(lazy(() => import('./attach').then((m) => m.default)));

  target(
    program
      .command('cluster:nodes')
      .description(
        'Every node of a cluster: its Hetzner control planes and workers and the machines attached to it',
      ),
  ).action(lazy(() => import('./nodes').then((m) => m.default)));

  target(
    program
      .command('cluster:pause')
      .description(
        'Pause an attached machine (cordon): nothing new runs there, running work stays',
      ),
  )
    .option('-n, --name <name>', 'Machine name (see cluster:nodes)')
    .action(lazy(() => import('./pause').then((m) => m.pause)));

  target(
    program
      .command('cluster:resume')
      .description('Let new work run on a paused machine again (uncordon)'),
  )
    .option('-n, --name <name>', 'Machine name (see cluster:nodes)')
    .action(lazy(() => import('./pause').then((m) => m.resume)));

  target(
    program
      .command('cluster:node-storage')
      .description(
        'Let an attached machine carry volumes on its own disk (it restarts once), or stop with --off',
      ),
  )
    .option('-n, --name <name>', 'Machine name (see cluster:nodes)')
    .option('--off', 'Stop carrying volumes (refused while it holds one)')
    .option('--no-wait', 'Do not wait until the machine is ready')
    .option('--timeout <minutes>', 'How long to wait (default 40)')
    .action(lazy(() => import('./node-storage').then((m) => m.default)));

  target(
    program
      .command('cluster:reset-machine')
      .description(
        'Bring a detached machine back to maintenance mode to attach it again (wipes its config and data, keeps the boot loader)',
      ),
  )
    .option('-n, --name <name>', 'Machine name')
    .option('--node-ip <nodeIp>', "The machine's address on your network")
    .option('--yes', 'Do not ask for confirmation')
    .action(lazy(() => import('./reset-machine').then((m) => m.default)));

  target(
    program
      .command('cluster:talosconfig')
      .description(
        'A short-lived talosconfig for one of your Talos clusters (admin of its machines with talosctl) - printed, or saved with -o',
      ),
  )
    .option(
      '-o, --output <output>',
      'Write to this file (mode 600) instead of stdout',
    )
    .option(
      '--ttl <minutes>',
      'How long it works, 5 to 1440 minutes (default 60)',
    )
    .action(lazy(() => import('./talosconfig').then((m) => m.default)));

  target(
    program
      .command('cluster:detach')
      .description(
        'Drain and remove an attached machine from a cluster (reset the machine afterwards)',
      ),
  )
    .option('-n, --name <name>', 'Machine name (see cluster:nodes)')
    .option('--yes', 'Do not ask for confirmation')
    .action(lazy(() => import('./detach').then((m) => m.default)));

  target(
    program
      .command('cluster:health')
      .description(
        "A cluster's health as a dashboard: CPU/memory requested and used (of what the cluster may use), nodes and open issues",
      ),
  )
    .option(
      '-w, --watch [seconds]',
      'Redraw every 30 s (or the given seconds) until Ctrl+C',
    )
    .option('--json', 'Machine-readable output')
    .action(lazy(() => import('./health').then((m) => m.default)));

  target(
    program
      .command('cluster:scale-events')
      .description('Manual and autoscaler scale history, newest first'),
  )
    .option('--limit <limit>', 'How many events (default 20)')
    .action(lazy(() => import('./scale-events').then((m) => m.default)));

  program
    .command('cluster:cost')
    .description(
      "Month-to-date cost and the monthly estimate of the project's private clusters",
    )
    .option('-p, --project <project>')
    .action(lazy(() => import('./cost').then((m) => m.default)));

  target(
    program
      .command('cluster:scale')
      .description(
        'Set the number of worker nodes (1-10) of a multi-node cluster - billed per node-hour',
      ),
  )
    .option('--workers <workers>', 'Worker nodes, 1-10')
    .option('--wait', 'Block until the cluster settles')
    .action(lazy(() => import('./scale').then((m) => m.default)));

  target(
    program
      .command('cluster:scale:control-planes')
      .description('Set the number of control-plane nodes (1, 3 or 5)'),
  )
    .option('--count <count>', 'Control planes: 1, 3 or 5')
    .option('--wait', 'Block until the cluster settles')
    .action(
      lazy(() => import('./scale-control-planes').then((m) => m.default)),
    );

  target(
    program
      .command('cluster:autoscale')
      .description(
        'Change the worker autoscaling policy - only the flags you pass change',
      ),
  )
    .option('--enable', 'Turn autoscaling on (multi-node clusters only)')
    .option('--disable', 'Turn autoscaling off')
    .option('--min <min>', 'Minimum workers (1-10)')
    .option('--max <max>', 'Maximum workers (1-10)')
    .option('--cpuUp <percent>', 'Scale up at this CPU % (1-100)')
    .option('--memUp <percent>', 'Scale up at this memory % (1-100)')
    .option('--cpuDown <percent>', 'Scale down below this CPU % (1-100)')
    .option('--memDown <percent>', 'Scale down below this memory % (1-100)')
    .option('--samples <n>', 'Consecutive readings before acting (1-20)')
    .option('--cooldown <minutes>', 'Minutes between scale actions (1-1440)')
    .option(
      '--profile <profile>',
      'conservative | balanced | aggressive presets the thresholds above; custom uses them as given',
    )
    .option(
      '--serverTypes <types>',
      'Comma-separated worker server types in order of preference, e.g. cx33,cpx22 (the next is used when one is out of stock); "" = the cluster\'s own type',
    )
    .option('--step <n>', 'Workers added per scale-up (1-3, custom profile)')
    .option(
      '--mode <mode>',
      'thresholds (CPU/memory %) | pods (create the cheapest nodes that fit unschedulable pods)',
    )
    .option(
      '--consolidation',
      'pods mode: remove the newest worker when its pods fit elsewhere',
    )
    .option('--no-consolidation', 'pods mode: never remove workers by itself')
    .option(
      '--replace-cheaper',
      'pods mode: swap a worker for one cheaper machine that holds all its pods (default on)',
    )
    .option(
      '--no-replace-cheaper',
      'pods mode: never replace a worker by a cheaper type',
    )
    .option(
      '--any-available-type',
      'when none of --serverTypes can be provisioned, use the cheapest available type of the same architecture at least as big',
    )
    .option(
      '--no-any-available-type',
      'only the types in --serverTypes (default)',
    )
    .option(
      '--other-locations',
      'when a type is out of stock in the cluster location, create the worker in another location of the same network zone (fsn1/nbg1/hel1)',
    )
    .option(
      '--no-other-locations',
      'workers only in the cluster location (default)',
    )
    .option(
      '--minNodeAge <minutes>',
      'pods mode: never remove a worker younger than this (5-1440)',
    )
    .action(lazy(() => import('./autoscale').then((m) => m.default)));

  target(
    program
      .command('cluster:plan')
      .description(
        'Why pods are pending and what the pods-mode autoscaler would do: a verdict per pod, the nodes it would create, consolidation',
      ),
  ).action(lazy(() => import('./plan').then((m) => m.default)));

  target(
    program
      .command('cluster:multi-node')
      .description(
        'Convert a single-node cluster to dedicated worker nodes (required for autoscaling)',
      ),
  )
    .option('--workers <workers>', 'Worker nodes, 1-10')
    .option('--wait', 'Block until the cluster settles')
    .action(lazy(() => import('./multi-node').then((m) => m.default)));

  target(
    program
      .command('cluster:single-node')
      .description(
        'Convert a multi-node cluster back to a single node (removes the worker nodes)',
      ),
  )
    .option('--wait', 'Block until the cluster settles')
    .action(lazy(() => import('./single-node').then((m) => m.default)));

  target(
    program
      .command('cluster:load-balancer')
      .description(
        "Add or remove the cluster's load balancer (billed per hour while enabled). On a virtual cluster this is its dedicated LB - its own IP; the platform subdomain keeps working either way",
      ),
  )
    .option('--enable', 'Add the load balancer')
    .option('--disable', 'Remove the load balancer')
    .option('--wait', 'Block until the cluster settles')
    .action(lazy(() => import('./load-balancer').then((m) => m.default)));

  target(
    program
      .command('cluster:runtime')
      .description(
        "Show or change the cluster runtime's control plane: high availability (3 copies spread across machines), reserved CPU/memory, priority over lambda pods. Only the flags given change; re-applies the runtime in the background",
      ),
  )
    .option('--high-availability', '3 copies of the control plane')
    .option('--no-high-availability', 'Back to 1 copy (router 2)')
    .option('--reserve-resources', 'Reserve the recommended CPU/memory')
    .option('--no-reserve-resources', 'Reserve nothing')
    .option('--system-priority', 'Control plane outranks lambda pods')
    .option('--no-system-priority', 'Same priority as lambda pods')
    .option('--wait', 'Block until the cluster settles')
    .action(lazy(() => import('./runtime').then((m) => m.default)));
}
