import { defer, lastValueFrom, map, of, switchMap, tap } from 'rxjs';

import { projectForChange } from '~/helpers';
import { MarketplaceApi } from '~/services/marketplace-api';
import { step, ui } from '~/services/ui';

import { checkedApp$, scopeOf } from './app';

const trialOf = (value: string) => {
  const id = value.trim();
  if (!/^[0-9a-f]{24}$/i.test(id)) {
    throw new Error(
      `--try is the id of a project, not "${value}" - gcli project:list shows yours`,
    );
  }
  return id;
};

/**
 * gcli marketplace:submit --try <project> - the app, checked, and the lambdas
 * that run in its project now become a version that waits. Deciding about it
 * is a person's act in the dashboard, so no command does it.
 */
export default (
  path: string | undefined,
  cmd: { try: string; project?: string },
) =>
  lastValueFrom(
    defer(() => of(trialOf(cmd.try))).pipe(
      switchMap((trial) =>
        checkedApp$(path).pipe(map((checked) => ({ ...checked, trial }))),
      ),
      switchMap(({ root, app, trial }) =>
        projectForChange(cmd.project, root).pipe(
          switchMap(({ id }) =>
            MarketplaceApi.propose(id, app, trial).pipe(
              step(`sending ${app.version}`, {
                scope: scopeOf(app),
                done: () => `${app.version} sent`,
              }),
            ),
          ),
        ),
      ),
      tap(({ name, version, trialProjectId }) => {
        ui.done(`${name} ${version} waits for a person at Lambforge`);
        ui.summary([
          [
            'Try it',
            `in the Marketplace of project ${trialProjectId}, only there until then`,
          ],
          ['Follow it', 'gcli marketplace:status'],
        ]);
      }),
    ),
  );
