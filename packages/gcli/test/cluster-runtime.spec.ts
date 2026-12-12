import 'jest';

import { of } from 'rxjs';

jest.mock('../src/services/gql-client', () => ({
  GraphqlClienAPI: { query: jest.fn() },
}));
jest.mock('../src/helpers', () => ({
  parseProjectId: jest.fn(),
  projectIdForChange: jest.fn(),
  resolveClusterId: jest.fn(),
}));

import runtime, {
  runtimeChanges,
  toInput,
} from '../src/commands/cluster/runtime';
import {
  parseProjectId,
  projectIdForChange,
  resolveClusterId,
} from '../src/helpers';
import { GraphqlClienAPI } from '../src/services/gql-client';

describe('cluster:runtime', () => {
  beforeEach(() => {
    (parseProjectId as jest.Mock).mockReturnValue(of('p1'));
    (projectIdForChange as jest.Mock).mockReturnValue(of('p1'));
    (resolveClusterId as jest.Mock).mockReturnValue(of('c1'));
  });

  it('only the flags given are changes', () => {
    expect(runtimeChanges({ highAvailability: true })).toEqual({
      highAvailability: true,
    });
    expect(
      runtimeChanges({ reserveResources: false, systemPriority: true }),
    ).toEqual({ reservedResources: false, systemPriority: true });
    expect(runtimeChanges({})).toEqual({});
  });

  it('stored options become an input: no __typename, nulls or empty objects', () => {
    expect(
      toInput({
        __typename: 'ClusterFissionOptions',
        archivePrunerEnabled: true,
        eventHooksNamespace: null,
        router: { __typename: 'RouterOptions', replicas: 2, resources: null },
        executor: { resources: null },
      }),
    ).toEqual({ archivePrunerEnabled: true, router: { replicas: 2 } });
  });

  it('sends the current options with the change (the server replaces them)', async () => {
    const query = GraphqlClienAPI.query as jest.Mock;
    query.mockReset();
    query
      .mockReturnValueOnce(
        of({
          projectClusters: [
            {
              id: 'c1',
              options: {
                fission: {
                  archivePrunerEnabled: true,
                  router: { replicas: 2 },
                },
              },
            },
          ],
        }),
      )
      .mockReturnValueOnce(
        of({
          updateProjectClusterFissionOptions: {
            id: 'c1',
            name: 'one',
            status: 'updating',
          },
        }),
      );
    await runtime({ cluster: 'c1', highAvailability: true });
    expect(query.mock.calls[1][0].variables).toEqual({
      projectId: 'p1',
      clusterId: 'c1',
      fissionOptions: {
        archivePrunerEnabled: true,
        router: { replicas: 2 },
        highAvailability: true,
      },
    });
  });
});
