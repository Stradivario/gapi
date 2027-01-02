import { lastValueFrom, switchMap, tap } from 'rxjs';

import { parseProjectId } from '~/helpers';
import { AppRelease, MarketplaceApi } from '~/services/marketplace-api';
import { ui } from '~/services/ui';

/** What a state of the server is called here; another one = its own name. */
const STATES: Record<string, string> = {
  'changes-asked': 'changes asked',
  approved: 'for everybody',
};
const wordFor = (state: string) => STATES[state] ?? state;

const at = (date?: string | null) => date?.slice(0, 16).replace('T', ' ');

/** The conversation about the newest version of every app, and why an app is
    not offered any more. */
function tell(releases: AppRelease[]) {
  releases
    .filter((r) => r === releases.find(({ app }) => app === r.app))
    .filter((r) => r.notes.length || r.appState !== 'listed')
    .forEach((r) => {
      ui.header(`${r.name} ${r.version}: ${wordFor(r.state)}`);
      if (r.appState !== 'listed') {
        const why = r.appReason ? `: ${r.appReason}` : '';
        ui.warn(`the app is ${r.appState}${why}`);
      }
      r.notes.forEach(({ name, side, text, decision, at: when }) => {
        const who = side === 'lambforge' ? 'Lambforge' : 'publisher';
        const head = [
          name ? `${name} (${who})` : who,
          at(when),
          decision && wordFor(decision),
        ];
        ui.print(ui.dim(head.filter(Boolean).join(' - ')));
        if (text) ui.print(text.replace(/^/gm, '  '));
      });
    });
}

/** gcli marketplace:status - the versions this project has sent, and what was
    said about the newest. */
export default (cmd: { project?: string; json?: boolean }) =>
  lastValueFrom(
    parseProjectId(cmd.project).pipe(
      switchMap((projectId) => MarketplaceApi.releases(projectId)),
      tap((releases) => {
        if (cmd.json) return ui.print(JSON.stringify(releases, null, 2));
        if (!releases.length) {
          return ui.info(
            'This project has sent no app yet - gcli marketplace:submit --help',
          );
        }
        ui.table(
          releases.map((r) => ({
            app: r.app,
            version: r.version,
            state: wordFor(r.state),
            'tried in': r.trialProjectId,
            sent: at(r.createdAt),
          })),
        );
        tell(releases);
      }),
    ),
  );
