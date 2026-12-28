import { lastValueFrom, of } from 'rxjs';

import {
  confirmCreateOnDefault,
  followDeploy,
} from '~/commands/lambda/helpers';
import { GraphqlClienAPI } from '~/services/gql-client';

jest.mock('node-fetch', () => ({ __esModule: true, default: jest.fn() }));

/** What `lambda:create` says when it stops (features project-guard, cli-output). */
describe('lambda:create messages', () => {
  afterEach(() => jest.restoreAllMocks());

  it('off a terminal: names the pin and --yes', () => {
    const tty = process.stdin.isTTY;
    process.stdin.isTTY = false;
    const asked = lastValueFrom(
      confirmCreateOnDefault({} as never, 'createLambda', {
        id: 'p1',
        name: 'shop',
        source: 'default',
      }),
    ).finally(() => (process.stdin.isTTY = tty));
    return expect(asked).rejects.toThrow(
      /project shop .*no terminal to ask on; pin the project in the root lambforge\.yaml .* --yes/,
    );
  });

  const failed = (type: 'createLambda' | 'updateLambda') => {
    let text = '';
    [process.stdout, process.stderr].forEach((s) =>
      jest.spyOn(s, 'write').mockImplementation((t) => {
        text += t;
        return true;
      }),
    );
    jest
      .spyOn(GraphqlClienAPI, 'getLambdaBuildStatus')
      .mockReturnValue(of({ failed: true, logsTail: 'boom' }) as never);
    jest.spyOn(GraphqlClienAPI, 'getLambda').mockReturnValue(of(null) as never);
    return lastValueFrom(
      followDeploy({ id: 'l1', name: 'api' } as never, type, 'api', true),
    ).then(
      () => 'no error',
      (e) => `${text}\n${e.message}`,
    );
  };

  it('a failed first build: the lambda is there, lambda:update is next', async () => {
    const said = await failed('createLambda');
    expect(said).toContain('deploy of api failed');
    expect(said).toContain('gcli lambda:build:log --name api');
    expect(said).toMatch(/api is created already.*gcli lambda:update/);
  });

  it('a failed update says nothing about creating', async () => {
    expect(await failed('updateLambda')).not.toContain('created already');
  });
});
