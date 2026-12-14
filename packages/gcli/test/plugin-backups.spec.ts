import 'jest';

import { of } from 'rxjs';

jest.mock('../src/services/gql-client', () => ({
  GraphqlClienAPI: {
    installPlugin: jest.fn(),
    updatePluginBackupSettings: jest.fn(),
    pluginBackups: jest.fn(),
    backupPluginNow: jest.fn(),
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
  Logger: {
    success: jest.fn(),
    table: jest.fn(),
    info: jest.fn(),
  },
}));

import { loadSpec } from '../src/commands/lambda/helpers/load-spec';
import { list, now } from '../src/commands/plugin/backups';
import {
  settingsOfSpec,
  sizeLabel,
} from '../src/commands/plugin/backups.types';
import install from '../src/commands/plugin/install';
import { parseProjectId, projectIdForChange } from '../src/helpers';
import { GraphqlClienAPI } from '../src/services/gql-client';

const api = GraphqlClienAPI as unknown as Record<string, jest.Mock>;

describe('plugin backups (feature plugin-backups)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (parseProjectId as jest.Mock).mockReturnValue(of('p1'));
    (projectIdForChange as jest.Mock).mockReturnValue(of('p1'));
    api.installPlugin.mockReturnValue(
      of({ plugin: { name: 'mongodb-plugin' } }),
    );
    api.updatePluginBackupSettings.mockReturnValue(
      of({
        schedule: {
          enabled: true,
          frequency: 'DAILY',
          time: '03:00',
          timezone: 'UTC',
        },
        retention: { daily: 7, weekly: 4, monthly: 12 },
      }),
    );
    api.pluginBackups.mockReturnValue(of({ backups: [] }));
    api.backupPluginNow.mockReturnValue(of({ busy: true, backups: [] }));
  });

  it('plugin:install applies plugin.backups from lambforge.yaml after the install', async () => {
    (loadSpec as jest.Mock).mockReturnValue(
      of({
        plugin: {
          name: 'mongodb-plugin',
          backups: {
            schedule: { enabled: true, frequency: 'DAILY', time: '03:00' },
            retention: { daily: 7, weekly: 4, monthly: 12 },
          },
        },
      }),
    );
    await install({ spec: 'lambforge.yaml' });
    expect(api.installPlugin).toHaveBeenCalledWith(
      'p1',
      'mongodb-plugin',
      undefined,
      undefined,
      undefined,
    );
    expect(api.updatePluginBackupSettings).toHaveBeenCalledWith(
      'p1',
      'mongodb-plugin',
      {
        schedule: { enabled: true, frequency: 'DAILY', time: '03:00' },
        retention: { daily: 7, weekly: 4, monthly: 12 },
      },
      undefined,
    );
  });

  it('plugin:install without plugin.backups leaves the backup settings alone', async () => {
    (loadSpec as jest.Mock).mockReturnValue(
      of({ plugin: { name: 'redis-plugin' } }),
    );
    await install({ spec: 'lambforge.yaml' });
    expect(api.updatePluginBackupSettings).not.toHaveBeenCalled();
  });

  it('plugin:backups / plugin:backup-now default to mongodb-plugin', async () => {
    await list({ cluster: 'c1' });
    expect(api.pluginBackups).toHaveBeenCalledWith(
      'p1',
      'mongodb-plugin',
      'c1',
    );
    await now({});
    expect(api.backupPluginNow).toHaveBeenCalledWith(
      'p1',
      'mongodb-plugin',
      undefined,
    );
  });

  it('only what the spec sets is sent; sizes read like the dashboard', () => {
    expect(settingsOfSpec({ databases: ['a'] })).toEqual({ databases: ['a'] });
    expect(sizeLabel(13_000_000)).toBe('12 MB');
    expect(sizeLabel(1536)).toBe('1.5 KB');
    expect(sizeLabel(null)).toBe('');
  });
});
