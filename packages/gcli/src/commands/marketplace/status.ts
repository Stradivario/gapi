import { lastValueFrom, switchMap, tap } from 'rxjs';

import { parseProjectId } from '~/helpers';
import { AppRelease, MarketplaceApi } from '~/services/marketplace-api';
import { ui } from '~/services/ui';

/** What became of a version; `all` = the newest first, as the server gives
    them. The server does not say why an older one is closed: a person declined
    it, or a newer version came before anybody decided. */
export function stateOf(release: AppRelease, all: AppRelease[]): string {
  if (release.approved) return 'for everybody';
  if (release.waiting) return 'waiting';
  return release === all.find((r) => r.app === release.app)
    ? 'declined'
    : 'declined or replaced';
}

/** gcli marketplace:status - the versions this project has sent. */
export default (cmd: { project?: string; json?: boolean }) =>
  lastValueFrom(
    parseProjectId(cmd.project).pipe(
      switchMap((projectId) => MarketplaceApi.releases(projectId)),
      tap((releases) => {
        const rows = releases.map((r) => ({
          ...r,
          state: stateOf(r, releases),
        }));
        if (cmd.json) return ui.print(JSON.stringify(rows, null, 2));
        if (!rows.length) {
          return ui.info(
            'This project has sent no app yet - gcli marketplace:submit --help',
          );
        }
        ui.table(
          rows.map((r) => ({
            app: r.app,
            version: r.version,
            state: r.state,
            'tried in': r.trialProjectId,
            sent: r.createdAt?.slice(0, 16).replace('T', ' '),
          })),
        );
      }),
    ),
  );
