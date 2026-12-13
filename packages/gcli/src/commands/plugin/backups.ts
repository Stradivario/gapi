import { lastValueFrom } from 'rxjs';
import { switchMap, tap } from 'rxjs/operators';

import { parseProjectId } from '~/helpers';
import { GraphqlClienAPI } from '~/services/gql-client';
import { Logger } from '~/services/log';

import { PluginBackupsView, sizeLabel } from './backups.types';

const show = (view: PluginBackupsView) => {
  const s = view.schedule;
  Logger.info(
    s?.enabled
      ? `Schedule: ${s.frequency} at ${s.time} (${s.timezone}); keeps ${view.retention?.daily} daily, ${view.retention?.weekly} weekly, ${view.retention?.monthly} monthly`
      : 'Schedule: off (Backup now only)',
  );
  const rows = view.backups ?? [];
  if (!rows.length) {
    Logger.info('No backups yet. See plugin:backup-now.');
    return;
  }
  Logger.table(
    rows.map((b) => ({
      date: b.requestedAt,
      status: b.status,
      size: sizeLabel(b.bytes),
      databases: (b.databases ?? []).join(', '),
      by: b.trigger === 'schedule' ? 'schedule' : (b.requestedBy ?? ''),
      error: b.error ?? '',
    })),
  );
};

/** Feature plugin-backups: `gcli plugin:backups` - the schedule and the
    backups of a plugin installation. */
export const list = (cmd: {
  project?: string;
  name?: string;
  cluster?: string;
}) =>
  lastValueFrom(
    parseProjectId(cmd.project).pipe(
      switchMap((projectId) =>
        GraphqlClienAPI.pluginBackups(
          projectId,
          cmd.name || 'mongodb-plugin',
          cmd.cluster,
        ),
      ),
      tap(show),
    ),
  );

/** Feature plugin-backups: `gcli plugin:backup-now` - starts a backup; it
    runs in the background (plugin:backups shows it). */
export const now = (cmd: {
  project?: string;
  name?: string;
  cluster?: string;
}) =>
  lastValueFrom(
    parseProjectId(cmd.project).pipe(
      switchMap((projectId) =>
        GraphqlClienAPI.backupPluginNow(
          projectId,
          cmd.name || 'mongodb-plugin',
          cmd.cluster,
        ),
      ),
      tap((view) => {
        Logger.success(
          'Backup started - it runs in the background. See plugin:backups.',
        );
        show(view);
      }),
    ),
  );
