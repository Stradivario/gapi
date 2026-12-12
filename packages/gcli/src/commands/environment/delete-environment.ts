import { lastValueFrom, of } from 'rxjs';
import { map, switchMap, tap } from 'rxjs/operators';

import { projectIdForChange, resolveClusterId } from '~/helpers';
import { GraphqlClienAPI } from '~/services/gql-client';
import { Logger } from '~/services/log';
import { Unboxed } from '~/types';

import { loadSpec } from '../lambda/helpers/load-spec';

export default (cmd: {
  spec: string;
  project: string;
  name: string;
  force: boolean;
  clusterId?: string;
  clusterName?: string;
}) =>
  lastValueFrom(
    projectIdForChange(cmd.project).pipe(
      /* --name names the environment to delete and wins over any spec: it
         was ignored before, so `environment:delete --name x` in a folder
         with a lambforge.yaml deleted THAT file's environment instead
         (a live shared one, 2026-12-09). Without --name the spec decides. */
      switchMap((projectId) =>
        cmd.name
          ? of({ projectId, name: cmd.name })
          : loadSpec(cmd.spec ?? 'env.yaml').pipe(
              map((data) => ({
                projectId,
                ...(data?.environment ?? data),
              })),
            ),
      ),
      switchMap(({ projectId, name }) =>
        resolveClusterId(projectId, {
          clusterId: cmd.clusterId,
          clusterName: cmd.clusterName,
        }).pipe(
          switchMap((clusterId) =>
            GraphqlClienAPI.deleteEnvironment(
              name,
              projectId,
              cmd.force,
              clusterId,
            ),
          ),
        ),
      ),
      tap((data) => {
        Logger.success(`Environment ${data?.name ?? ''} deleted`);
        const columns: (keyof Unboxed<typeof data>)[] = [
          'id',
          'name',
          'image',
          'builder',
          'poolSize',
          'minCpu',
          'maxCpu',
          'minMemory',
          'maxMemory',
          'region',
        ];
        Logger.table([data], columns);
      }),
    ),
  );
