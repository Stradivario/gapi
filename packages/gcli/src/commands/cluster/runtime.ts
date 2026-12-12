import { lastValueFrom } from 'rxjs';
import { map, switchMap } from 'rxjs/operators';

import { GraphqlClienAPI } from '~/services/gql-client';
import { Logger } from '~/services/log';

import {
  ClusterTargetOptions,
  resolveClusterTarget,
  runClusterChange,
} from './helpers/cluster-change';
import { ClusterChange, ClusterChangeFragment } from './types';

/**
 * cluster:runtime - the runtime control plane of a cluster (feature
 * fission-high-availability): high availability, reserved resources,
 * system priority. The server stores the options it is sent as a whole,
 * so the current ones are read first and only the flags given change.
 */
export interface RuntimeOptions extends ClusterTargetOptions {
  /** commander: --high-availability / --no-high-availability */
  highAvailability?: boolean;
  reserveResources?: boolean;
  systemPriority?: boolean;
  wait?: boolean;
}

const RESOURCES = `resources { requests { cpu memory } limits { cpu memory } }`;
const OPTIONS_FRAGMENT = `
archivePrunerEnabled
archivePrunerDryRun
workflowsEnabled
eventHooksEnabled
eventHooksNamespace
eventHooksFunction
eventHooksSubpath
highAvailability
reservedResources
systemPriority
persistence { enabled size }
router { replicas ${RESOURCES} }
executor { ${RESOURCES} }
storagesvc { ${RESOURCES} }
buildermgr { ${RESOURCES} }
timer { ${RESOURCES} }
webhook { ${RESOURCES} }
tenantcontroller { ${RESOURCES} }
`;

type Options = Record<string, unknown>;

/** The stored options as an input: no __typename, no nulls. */
export const toInput = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(toInput);
  if (!value || typeof value !== 'object') return value;
  const out: Options = {};
  for (const [key, v] of Object.entries(value)) {
    if (key === '__typename' || v === null || v === undefined) continue;
    const inner = toInput(v);
    if (inner && typeof inner === 'object' && !Object.keys(inner).length) {
      continue;
    }
    out[key] = inner;
  }
  return out;
};

/** The flags given, as option changes. */
export const runtimeChanges = (cmd: RuntimeOptions): Options => {
  const changes: Options = {};
  if (cmd.highAvailability !== undefined) {
    changes.highAvailability = cmd.highAvailability;
  }
  if (cmd.reserveResources !== undefined) {
    changes.reservedResources = cmd.reserveResources;
  }
  if (cmd.systemPriority !== undefined) {
    changes.systemPriority = cmd.systemPriority;
  }
  return changes;
};

export default async (cmd: RuntimeOptions) => {
  const changes = runtimeChanges(cmd);
  const { projectId, clusterId } = await resolveClusterTarget(cmd, {
    change: Object.keys(changes).length > 0,
  });
  const current$ = GraphqlClienAPI.query<{
    projectClusters: { id: string; options?: { fission?: Options } }[];
  }>({
    query: `query projectClusterRuntime($projectId: String!) {
      projectClusters(projectId: $projectId) { id options { fission { ${OPTIONS_FRAGMENT} } } }
    }`,
    variables: { projectId },
  }).pipe(
    map(
      (res) =>
        (toInput(
          res.projectClusters.find((c) => c.id === clusterId)?.options
            ?.fission ?? {},
        ) ?? {}) as Options,
    ),
  );

  if (!Object.keys(changes).length) {
    const current = await lastValueFrom(current$);
    Logger.table([
      {
        clusterId,
        highAvailability: !!current.highAvailability,
        reservedResources: !!current.reservedResources,
        systemPriority: !!current.systemPriority,
      },
    ]);
    return current;
  }

  return runClusterChange(
    'Runtime options',
    projectId,
    current$.pipe(
      switchMap((current) =>
        GraphqlClienAPI.query<{
          updateProjectClusterFissionOptions: ClusterChange;
        }>({
          query: `mutation updateProjectClusterFissionOptions($projectId: String!, $clusterId: String!, $fissionOptions: FissionOptionsInput!) {
            updateProjectClusterFissionOptions(projectId: $projectId, clusterId: $clusterId, fissionOptions: $fissionOptions) { ${ClusterChangeFragment} }
          }`,
          variables: {
            projectId,
            clusterId,
            fissionOptions: { ...current, ...changes },
          },
        }),
      ),
      map((res) => res.updateProjectClusterFissionOptions),
    ),
    cmd.wait,
  );
};
