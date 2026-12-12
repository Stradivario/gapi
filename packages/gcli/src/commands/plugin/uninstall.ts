import { lastValueFrom } from 'rxjs';
import { switchMap, tap } from 'rxjs/operators';

import { projectIdForChange } from '~/helpers';
import { GraphqlClienAPI } from '~/services/gql-client';
import { Logger } from '~/services/log';

export default (cmd: { project?: string; name: string; cluster?: string }) =>
  lastValueFrom(
    projectIdForChange(cmd.project).pipe(
      switchMap((projectId) =>
        GraphqlClienAPI.uninstallPlugin(projectId, cmd.name, cmd.cluster),
      ),
      tap((pluginName) => {
        Logger.success(`Plugin ${pluginName} removed`);
      }),
    ),
  );
