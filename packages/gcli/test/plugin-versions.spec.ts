import 'jest';

import { readFileSync } from 'fs';
import { join } from 'path';
import { of } from 'rxjs';

jest.mock('../src/services/gql-client', () => ({
  GraphqlClienAPI: {
    installPlugin: jest.fn(),
    updatePluginBackupSettings: jest.fn(),
  },
}));
jest.mock('../src/helpers', () => ({
  parseProjectId: jest.fn(),
  projectIdForChange: jest.fn(),
}));
jest.mock('../src/commands/lambda/helpers/load-spec', () => ({
  loadSpec: jest.fn(),
}));
jest.mock('../src/services/log', () => ({
  Logger: { success: jest.fn(), table: jest.fn(), info: jest.fn() },
}));

import { loadSpec } from '../src/commands/lambda/helpers/load-spec';
import install from '../src/commands/plugin/install';
import { projectIdForChange } from '../src/helpers';
import { GraphqlClienAPI } from '../src/services/gql-client';

const api = GraphqlClienAPI as unknown as Record<string, jest.Mock>;

/* Feature plugin-versions: lambforge.yaml `plugin.version` and
   `plugin:install --plugin-version`. */
describe('plugin versions (feature plugin-versions)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (projectIdForChange as jest.Mock).mockReturnValue(of('p1'));
    api.installPlugin.mockReturnValue(
      of({ plugin: { name: 'mongodb-plugin' }, versionLabel: 'MongoDB 9.0.9' }),
    );
  });

  it('plugin:install sends plugin.version from lambforge.yaml', async () => {
    (loadSpec as jest.Mock).mockReturnValue(
      of({ plugin: { name: 'mongodb-plugin', version: '9.0.9' } }),
    );
    await install({ spec: 'lambforge.yaml' });
    expect(api.installPlugin).toHaveBeenCalledWith(
      'p1',
      'mongodb-plugin',
      undefined,
      undefined,
      '9.0.9',
    );
  });

  it('--plugin-version wins over the spec; none = the server default', async () => {
    (loadSpec as jest.Mock).mockReturnValue(
      of({ plugin: { name: 'mongodb-plugin', version: '9.0.9' } }),
    );
    await install({ spec: 'lambforge.yaml', pluginVersion: '7.0.50' });
    expect(api.installPlugin.mock.calls[0][4]).toBe('7.0.50');
    (loadSpec as jest.Mock).mockReturnValue(
      of({ plugin: { name: 'mongodb-plugin' } }),
    );
    await install({ spec: 'lambforge.yaml' });
    expect(api.installPlugin.mock.calls[1][4]).toBeUndefined();
  });

  it('the schema takes an exact version only, never "latest" or "8.0"', () => {
    const schema = JSON.parse(
      readFileSync(
        join(__dirname, '..', 'src', 'schema', 'lambforge.schema.json'),
        'utf8',
      ),
    );
    const version = schema.properties.plugin.properties.version;
    expect(version.type).toBe('string');
    const valid = (v: string) => new RegExp(version.pattern).test(v);
    expect(valid('8.0.40')).toBe(true);
    expect(valid('6.0.19')).toBe(true);
    expect(valid('latest')).toBe(false);
    expect(valid('8.0')).toBe(false);
  });
});
