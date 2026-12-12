import { lastValueFrom } from 'rxjs';
import { from } from 'rxjs';
import { map, switchMap, tap } from 'rxjs/operators';

import { projectIdForChange } from '~/helpers';
import { GraphqlClienAPI } from '~/services/gql-client';
import { Logger } from '~/services/log';

import { loadSpec } from '../lambda/helpers/load-spec';
import { ClusterDesired } from './helpers/plan';
import { pollUntilReady } from './helpers/poll-until-ready';
import { provisionVirtualCluster } from './helpers/virtual-cluster';

type ClusterYamlSpec = ClusterDesired;

export default async (
  cmd: {
    spec?: string;
    project?: string;
    wait?: boolean;
    virtual?: boolean;
    dedicatedLb?: boolean;
    highAvailability?: boolean;
    /** commander --no-reserve-resources: default true */
    reserveResources?: boolean;
    /** commander --no-system-priority: default true */
    systemPriority?: boolean;
  } & Partial<ClusterYamlSpec>,
) => {
  const result = await lastValueFrom(
    projectIdForChange(cmd.project).pipe(
      switchMap((projectId) =>
        loadSpec<{ cluster?: ClusterYamlSpec } & Partial<ClusterYamlSpec>>(
          cmd.spec ?? 'cluster.yaml',
        ).pipe(
          map((data) => ({
            projectId,
            ...(data ? (data.cluster ?? data) : {}),
          })),
        ),
      ),
      switchMap(({ projectId, ...data }) =>
        (cmd.virtual || data.provider === 'vcluster'
          ? from(
              provisionVirtualCluster(
                projectId,
                cmd.name || data.name,
                cmd.host ?? data.host,
                cmd.dedicatedLb ?? data.loadBalancer,
              ),
            )
          : GraphqlClienAPI.provisionProjectCluster(projectId, {
              name: cmd.name || data.name,
              imageId: cmd.imageId || data.imageId,
              serverType: cmd.serverType || data.serverType,
              location: cmd.location || data.location,
              workers: cmd.workers ?? data.workers,
              singleNode: cmd.singleNode ?? data.singleNode,
              withLoadBalancer: data.loadBalancer,
              controlPlanes: data.controlPlanes,
              // spec `runtime:`; a typed flag wins (commander gives the
              // --no-* flags a default of true, so only false is "typed")
              fissionOptions: {
                highAvailability:
                  cmd.highAvailability || data.runtime?.highAvailability,
                reservedResources:
                  cmd.reserveResources === false
                    ? false
                    : (data.runtime?.reservedResources ?? true),
                systemPriority:
                  cmd.systemPriority === false
                    ? false
                    : (data.runtime?.systemPriority ?? true),
              },
            })
        ).pipe(map((cluster) => ({ projectId, cluster }))),
      ),
      tap(({ cluster }) => {
        Logger.table([cluster]);
        if (!cmd.wait) {
          Logger.info(
            `Provisioning runs in the background - this takes several minutes. Re-run with --wait to block until it's ready, or 'cluster:list --project ${cluster.projectId}' to check progress.`,
          );
        }
      }),
    ),
  );

  if (!cmd.wait) {
    return result.cluster;
  }

  Logger.info(`Waiting for cluster ${result.cluster.id} to become ready...`);
  const finalCluster = await pollUntilReady(
    result.projectId,
    result.cluster.id,
  );
  Logger.info(`Cluster status: ${finalCluster.status}`);
  Logger.table([finalCluster]);
  return finalCluster;
};
