import { writeFile } from 'fs';
import { from, lastValueFrom } from 'rxjs';
import { map, switchMap, tap } from 'rxjs/operators';
import { promisify } from 'util';

import { parseProjectId } from '~/helpers';
import { GraphqlClienAPI } from '~/services/gql-client';
import { ui } from '~/services/ui';
import { projectDirectory } from '~/types';

export default async (cmd: string) => {
  return lastValueFrom(
    parseProjectId(cmd).pipe(
      switchMap((projectId) =>
        GraphqlClienAPI.getProject(projectId).pipe(map(() => projectId)),
      ),
      switchMap((projectId) =>
        from(
          promisify(writeFile)(projectDirectory, projectId, {
            encoding: 'utf-8',
          }),
        ).pipe(map(() => projectId)),
      ),
      // a folder's lambforge.yaml `project` still wins over this default
      tap((projectId) =>
        ui.info(
          `Default project: ${projectId}. A lambforge.yaml with \`project: { id: ${projectId}, name: <name> }\` in your repository pins it for that folder - it wins over this default.`,
        ),
      ),
      map(() => undefined),
    ),
  );
};
