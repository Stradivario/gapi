import { lastValueFrom } from 'rxjs';
import { switchMap, tap } from 'rxjs/operators';

import { projectIdForChange } from '~/helpers';
import { GraphqlClienAPI } from '~/services/gql-client';
import { Logger } from '~/services/log';

export default (cmd: { project?: string; id: string }) =>
  lastValueFrom(
    projectIdForChange(cmd.project).pipe(
      switchMap((projectId) =>
        GraphqlClienAPI.uninstallRabbitMq(cmd.id, projectId),
      ),
      tap((broker) => {
        Logger.success(`RabbitMQ broker ${broker?.name ?? ''} removed`);
        Logger.table([broker]);
      }),
    ),
  );
