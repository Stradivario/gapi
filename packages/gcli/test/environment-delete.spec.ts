import 'jest';

jest.mock('../src/services/gql-client', () => ({
  GraphqlClienAPI: { deleteEnvironment: jest.fn() },
}));
jest.mock('../src/helpers', () => ({
  projectIdForChange: jest.fn(),
  resolveClusterId: jest.fn(),
}));
jest.mock('../src/commands/lambda/helpers/load-spec', () => ({
  loadSpec: jest.fn(),
}));

import { of } from 'rxjs';

import deleteEnvironment from '../src/commands/environment/delete-environment';
import { loadSpec } from '../src/commands/lambda/helpers/load-spec';
import { projectIdForChange, resolveClusterId } from '../src/helpers';
import { GraphqlClienAPI } from '../src/services/gql-client';

const api = GraphqlClienAPI as unknown as Record<string, jest.Mock>;

describe('[environment:delete]', () => {
  beforeEach(() => {
    api.deleteEnvironment.mockReset();
    (loadSpec as jest.Mock).mockReset();
    (projectIdForChange as jest.Mock).mockReturnValue(of('proj-1'));
    (resolveClusterId as jest.Mock).mockReturnValue(of('cluster-1'));
    api.deleteEnvironment.mockImplementation((name) => of({ id: 'e1', name }));
    jest.spyOn(console, 'table').mockImplementation(() => undefined);
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
  });

  afterEach(() => jest.restoreAllMocks());

  it('--name names the environment, never the spec in the folder (2026-12-09)', async () => {
    (loadSpec as jest.Mock).mockReturnValue(
      of({ environment: { name: 'live-shared-env' } }),
    );
    await deleteEnvironment({
      name: 'cluster-worker',
      project: 'p',
      spec: undefined,
      force: false,
    });
    expect(loadSpec).not.toHaveBeenCalled();
    expect(api.deleteEnvironment).toHaveBeenCalledWith(
      'cluster-worker',
      'proj-1',
      false,
      'cluster-1',
    );
  });

  it('without --name the spec decides', async () => {
    (loadSpec as jest.Mock).mockReturnValue(
      of({ environment: { name: 'from-spec' } }),
    );
    await deleteEnvironment({
      name: undefined,
      project: 'p',
      spec: 'env.yaml',
      force: false,
    });
    expect(api.deleteEnvironment).toHaveBeenCalledWith(
      'from-spec',
      'proj-1',
      false,
      'cluster-1',
    );
  });
});
