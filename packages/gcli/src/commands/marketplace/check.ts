import { lastValueFrom, tap } from 'rxjs';

import { ui } from '~/services/ui';

import { checkedApp$, scopeOf } from './app';

/** gcli marketplace:check [path] - needs no sign-in and sends nothing. */
export default (path?: string) =>
  lastValueFrom(
    checkedApp$(path).pipe(
      tap(({ app }) => {
        const list = (all: { name?: string; id?: string }[] = []) =>
          all.map((one) => one.id ?? one.name).join(', ');
        ui.success(`${app.version} has no mistakes`, scopeOf(app));
        ui.summary([
          ['Sizes', list(app.sizes)],
          ['Lambdas', list(app.lambdas)],
          ['Plugins', list(app.plugins)],
          ['Extras', list(app.extras)],
          ['Agents', list(app.agents)],
        ]);
      }),
    ),
  );
