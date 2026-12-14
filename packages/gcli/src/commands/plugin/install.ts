import { lastValueFrom, of } from 'rxjs';
import { catchError, map, switchMap, tap } from 'rxjs/operators';

import { projectIdForChange } from '~/helpers';
import { GraphqlClienAPI } from '~/services/gql-client';
import { Logger } from '~/services/log';

import { loadSpec } from '../lambda/helpers/load-spec';
import { PluginBackupsSpec, settingsOfSpec } from './backups.types';

interface PluginYamlSpec {
  name: string;
  clusterId?: string;
  config?: Record<string, unknown>;
  /** feature plugin-backups: applied after the install */
  backups?: PluginBackupsSpec;
  /** feature plugin-versions: an exact version ("8.0.40"), fixed after
      install; unset = the default on that cluster */
  version?: string;
}

export default (cmd: {
  spec?: string;
  project?: string;
  name?: string;
  cluster?: string;
  pluginVersion?: string;
}) =>
  lastValueFrom(
    projectIdForChange(cmd.project).pipe(
      switchMap((projectId) =>
        loadSpec<{ plugin?: PluginYamlSpec } & Partial<PluginYamlSpec>>(
          cmd.spec ?? 'plugin.yaml',
        ).pipe(
          // No spec file is required at all if --name/--cluster fully
          // cover it (unlike every other resource here, a plugin install
          // is often just "install this by name", no YAML needed).
          catchError(() => of(undefined)),
          map((data) => ({
            projectId,
            ...(data ? (data.plugin ?? data) : {}),
          })),
        ),
      ),
      switchMap(({ projectId, ...data }) =>
        GraphqlClienAPI.installPlugin(
          projectId,
          cmd.name || data.name,
          data.config,
          cmd.cluster || data.clusterId,
          cmd.pluginVersion || data.version,
        ).pipe(
          tap((installed) => {
            Logger.success('Plugin installed');
            Logger.table([installed]);
          }),
          switchMap((installed) =>
            data.backups
              ? GraphqlClienAPI.updatePluginBackupSettings(
                  projectId,
                  cmd.name || data.name,
                  settingsOfSpec(data.backups),
                  cmd.cluster || data.clusterId,
                ).pipe(
                  tap((view) =>
                    Logger.success(
                      view?.schedule?.enabled
                        ? `Backups: ${view.schedule.frequency} at ${view.schedule.time} (${view.schedule.timezone}), keeping ${view.retention?.daily}/${view.retention?.weekly}/${view.retention?.monthly} daily/weekly/monthly`
                        : 'Backups: schedule off (Backup now only)',
                    ),
                  ),
                  map(() => installed),
                )
              : of(installed),
          ),
        ),
      ),
    ),
  );
