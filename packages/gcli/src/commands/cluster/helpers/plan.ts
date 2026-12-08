import {
  ClusterAutoscalePolicy,
  ClusterChange,
  SCALING_PROFILES,
} from '../types';
import { MachineDesired, validateMachines } from './machines';

/**
 * The desired state of a private cluster - the `cluster:` section of
 * lambforge.yaml (or cluster.yaml). `cluster:apply` reconciles the real
 * cluster towards it; `cluster:create` reads the same section once.
 */
export interface ClusterDesired {
  name: string;
  /* 'vcluster' = a virtual cluster (own Kubernetes API + Fission, no
     servers) on `host`. Omitted = a private Talos cluster. */
  provider?: 'vcluster';
  /* Virtual clusters only: name of one of the project's private clusters
     to run on. Omitted = the shared Lambforge cluster. */
  host?: string;
  /* Needed only when the cluster does not exist yet. */
  imageId?: string;
  serverType?: string;
  location?: string;
  singleNode?: boolean;
  /* Worker nodes 1-10. With autoscale.enabled it is only the initial size. */
  workers?: number;
  /* 1, 3 or 5. */
  controlPlanes?: number;
  /* Talos: the cluster's LB. Virtual cluster: its DEDICATED LB (own IP,
     billed) - the platform subdomain works either way. */
  loadBalancer?: boolean;
  autoscale?: Omit<
    ClusterAutoscalePolicy,
    'lastScaledAt' | 'lastEvaluatedAt' | 'lastDecision'
  >;
  /* Machines of your own attached to the cluster (cluster:attach). apply
     only changes what is listed for an attached machine - today `storage`;
     it never attaches or detaches one. */
  machines?: MachineDesired[];
  /* The runtime's control plane (fission-high-availability). Set when the
     cluster is created; change later with `gcli cluster:runtime`. */
  runtime?: {
    highAvailability?: boolean;
    reservedResources?: boolean;
    systemPriority?: boolean;
  };
}

/** The current state `cluster:apply` reads (projectClusters). */
export type ClusterCurrent = ClusterChange & {
  autoscale?: ClusterAutoscalePolicy | null;
};

export type ClusterStep =
  | { kind: 'create'; description: string }
  | { kind: 'multi-node'; workers: number; description: string }
  | { kind: 'single-node'; description: string; destructive: true }
  | { kind: 'scale'; workers: number; description: string }
  | { kind: 'control-planes'; count: number; description: string }
  | {
      kind: 'load-balancer';
      enabled: boolean;
      description: string;
      destructive?: true;
    }
  | {
      kind: 'autoscale';
      input: ClusterAutoscalePolicy;
      description: string;
    };

export interface ClusterPlan {
  steps: ClusterStep[];
  notes: string[];
}

const AUTOSCALE_BOUNDS: Record<string, [number, number]> = {
  minWorkers: [1, 10],
  maxWorkers: [1, 10],
  cpuScaleUpPercent: [1, 100],
  memScaleUpPercent: [1, 100],
  cpuScaleDownPercent: [1, 100],
  memScaleDownPercent: [1, 100],
  samplesToScale: [1, 20],
  cooldownMinutes: [1, 1440],
  scaleUpStep: [1, 3],
  minNodeAgeMinutes: [5, 1440],
};

const SERVER_TYPE_NAME = /^[a-z]+[0-9]+[a-z]*$/;

const VIRTUAL_UNSUPPORTED = [
  'imageId',
  'serverType',
  'location',
  'singleNode',
  'workers',
  'controlPlanes',
  'autoscale',
  'machines',
] as const;

const intIn = (v: unknown, min: number, max: number) =>
  Number.isInteger(v) && (v as number) >= min && (v as number) <= max;

/** Readable errors for a desired state the server would refuse anyway. */
export const validateDesired = (d: ClusterDesired): string[] => {
  const errors: string[] = [];
  if (!d?.name) errors.push('cluster.name is required');
  if (d.provider !== undefined && d.provider !== 'vcluster') {
    errors.push("cluster.provider must be 'vcluster' (or omitted)");
  }
  if (d.provider === 'vcluster') {
    // A virtual cluster has no servers: none of the node settings apply.
    for (const key of VIRTUAL_UNSUPPORTED) {
      if (d[key] !== undefined) {
        errors.push(`cluster.${key} does not apply to a virtual cluster`);
      }
    }
    return errors;
  }
  if (d.host !== undefined) {
    errors.push("cluster.host needs provider: 'vcluster'");
  }
  errors.push(...validateMachines(d.machines));
  if (d.workers !== undefined && !intIn(d.workers, 1, 10)) {
    errors.push('cluster.workers must be an integer from 1 to 10');
  }
  if (d.controlPlanes !== undefined && ![1, 3, 5].includes(d.controlPlanes)) {
    errors.push('cluster.controlPlanes must be 1, 3 or 5');
  }
  for (const [key, value] of Object.entries(d.autoscale ?? {})) {
    if (key === 'enabled') {
      if (typeof value !== 'boolean') {
        errors.push('cluster.autoscale.enabled must be true or false');
      }
      continue;
    }
    if (key === 'scalingProfile') {
      if (!SCALING_PROFILES.includes(value as never)) {
        errors.push(
          `cluster.autoscale.scalingProfile must be one of ${SCALING_PROFILES.join(', ')}`,
        );
      }
      continue;
    }
    if (key === 'mode') {
      if (!['thresholds', 'pods'].includes(String(value))) {
        errors.push("cluster.autoscale.mode must be 'thresholds' or 'pods'");
      }
      continue;
    }
    if (key === 'consolidation') {
      if (typeof value !== 'boolean') {
        errors.push('cluster.autoscale.consolidation must be true or false');
      }
      continue;
    }
    if (key === 'pools') {
      const pools = value as unknown as Array<Record<string, unknown>>;
      if (
        !Array.isArray(pools) ||
        pools.length > 5 ||
        pools.some(
          (p) =>
            !p ||
            typeof p.name !== 'string' ||
            !Array.isArray(p.serverTypes) ||
            !(p.serverTypes as unknown[]).length,
        )
      ) {
        errors.push(
          'cluster.autoscale.pools must be up to 5 pools, each { name, serverTypes: [...], labels?, taints?, maxWorkers?, weight? }',
        );
      }
      continue;
    }
    if (key === 'serverTypes') {
      if (
        !Array.isArray(value) ||
        value.length > 10 ||
        value.some((t) => !SERVER_TYPE_NAME.test(String(t)))
      ) {
        errors.push(
          'cluster.autoscale.serverTypes must be a list of up to 10 Hetzner server types, e.g. [cx33, cpx22]',
        );
      }
      continue;
    }
    const bounds = AUTOSCALE_BOUNDS[key];
    if (!bounds) {
      errors.push(`cluster.autoscale.${key} is not a known setting`);
    } else if (!intIn(value, bounds[0], bounds[1])) {
      errors.push(
        `cluster.autoscale.${key} must be an integer from ${bounds[0]} to ${bounds[1]}`,
      );
    }
  }
  const a = d.autoscale ?? {};
  if (
    a.minWorkers !== undefined &&
    a.maxWorkers !== undefined &&
    a.maxWorkers < a.minWorkers
  ) {
    errors.push('cluster.autoscale.maxWorkers must be >= minWorkers');
  }
  if (d.singleNode && a.enabled) {
    errors.push(
      'cluster.autoscale.enabled needs a multi-node cluster (singleNode: false)',
    );
  }
  return errors;
};

/**
 * Ordered steps that turn `current` into `desired` (null = the cluster does
 * not exist yet). Each step is one cluster-provisioner job; the cluster must
 * be ready again before the next one, so the order matters: topology first,
 * then workers / control planes / load balancer, autoscaling last (it needs
 * a multi-node cluster). Keys missing from `desired` are left as they are.
 */
export const planClusterChanges = (
  current: ClusterCurrent | null,
  desired: ClusterDesired,
): ClusterPlan => {
  const steps: ClusterStep[] = [];
  const notes: string[] = [];
  const autoscaleOn = desired.autoscale?.enabled === true;

  if (desired.provider === 'vcluster') {
    // A virtual cluster has no nodes: only its existence and its dedicated
    // load balancer can be reconciled (it is created with the LB already).
    if (!current) {
      steps.push({
        kind: 'create',
        description: `create virtual cluster "${desired.name}" on ${
          desired.host ? `"${desired.host}"` : 'the shared cluster'
        }${desired.loadBalancer ? ' with a dedicated load balancer' : ''}`,
      });
    } else if (
      desired.loadBalancer !== undefined &&
      !!current.withLoadBalancer !== desired.loadBalancer
    ) {
      steps.push(
        desired.loadBalancer
          ? {
              kind: 'load-balancer',
              enabled: true,
              description:
                'add a dedicated load balancer (its own IP, billed; the subdomain stays)',
            }
          : {
              kind: 'load-balancer',
              enabled: false,
              description:
                'remove the dedicated load balancer (its IP is released; the subdomain stays)',
              destructive: true,
            },
      );
    }
    return { steps, notes };
  }

  if (!current) {
    steps.push({
      kind: 'create',
      description: `create cluster "${desired.name}"${
        desired.singleNode
          ? ' (single node)'
          : ` with ${desired.workers ?? desired.autoscale?.minWorkers ?? 1} worker(s)`
      }`,
    });
    // Created in the desired shape; only autoscaling is applied after.
    if (desired.autoscale && Object.keys(desired.autoscale).length) {
      steps.push({
        kind: 'autoscale',
        input: { ...desired.autoscale },
        description: 'set the autoscaling policy',
      });
    }
    return { steps, notes };
  }

  const topo = current.topology ?? {};
  const isSingle = !!topo.singleNode;
  let willBeSingle = isSingle;

  if (desired.singleNode === false && isSingle) {
    const workers = desired.workers ?? desired.autoscale?.minWorkers ?? 1;
    steps.push({
      kind: 'multi-node',
      workers,
      description: `convert to multi-node with ${workers} worker(s)`,
    });
    willBeSingle = false;
  } else if (desired.singleNode === true && !isSingle) {
    steps.push({
      kind: 'single-node',
      description: `convert to a single node (removes ${topo.workers ?? 'the'} worker node(s))`,
      destructive: true,
    });
    willBeSingle = true;
  }

  const convertedToMulti = steps.some((s) => s.kind === 'multi-node');
  if (desired.workers !== undefined && !willBeSingle && !convertedToMulti) {
    if (autoscaleOn) {
      notes.push(
        'workers is ignored while autoscale.enabled is true - the autoscaler owns the worker count (set autoscale.minWorkers/maxWorkers instead)',
      );
    } else if (topo.workers !== desired.workers) {
      steps.push({
        kind: 'scale',
        workers: desired.workers,
        description: `scale workers ${topo.workers ?? '?'} -> ${desired.workers}`,
      });
    }
  } else if (desired.workers !== undefined && willBeSingle) {
    notes.push('workers is ignored for a single-node cluster');
  }

  if (
    desired.controlPlanes !== undefined &&
    (topo.controlPlanes ?? 1) !== desired.controlPlanes
  ) {
    steps.push({
      kind: 'control-planes',
      count: desired.controlPlanes,
      description: `control planes ${topo.controlPlanes ?? 1} -> ${desired.controlPlanes}`,
    });
  }

  if (
    desired.loadBalancer !== undefined &&
    !!current.withLoadBalancer !== desired.loadBalancer
  ) {
    steps.push(
      desired.loadBalancer
        ? {
            kind: 'load-balancer',
            enabled: true,
            description: 'add the load balancer',
          }
        : {
            kind: 'load-balancer',
            enabled: false,
            description: 'remove the load balancer (its IP is released)',
            destructive: true,
          },
    );
  }

  if (desired.autoscale) {
    const now = current.autoscale ?? {};
    const changed: ClusterAutoscalePolicy = {};
    const same = (a: unknown, b: unknown) =>
      Array.isArray(a) || Array.isArray(b)
        ? JSON.stringify(a ?? []) === JSON.stringify(b ?? [])
        : a === b;
    for (const [key, value] of Object.entries(desired.autoscale)) {
      if (!same((now as Record<string, unknown>)[key], value)) {
        (changed as Record<string, unknown>)[key] = value;
      }
    }
    if (Object.keys(changed).length) {
      steps.push({
        kind: 'autoscale',
        input: changed,
        description: `autoscale: ${Object.entries(changed)
          .map(
            ([k, v]) =>
              `${k}=${
                k === 'pools'
                  ? `${(v as unknown[]).length} pool(s)`
                  : Array.isArray(v)
                    ? v.join(',')
                    : v
              }`,
          )
          .join(', ')}`,
      });
    }
  }

  return { steps, notes };
};
