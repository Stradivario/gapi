/** Feature plugin-backups - the `plugin.backups` section of lambforge.yaml
    and the API's PluginBackups view (local types until the next
    `npm run introspect`). */
export interface PluginBackupsSpec {
  schedule?: {
    enabled?: boolean;
    frequency?: 'EVERY_6_HOURS' | 'EVERY_12_HOURS' | 'DAILY' | 'WEEKLY';
    time?: string;
    weekday?: number;
    timezone?: string;
  };
  retention?: { daily?: number; weekly?: number; monthly?: number };
  databases?: string[];
  target?: 'platform';
}

export interface PluginBackupRow {
  id: string;
  status?: string | null;
  trigger?: string | null;
  requestedAt?: string | null;
  bytes?: number | null;
  databases?: string[] | null;
  requestedBy?: string | null;
  error?: string | null;
}

export interface PluginBackupsView {
  configured?: boolean | null;
  schedule?: PluginBackupsSpec['schedule'] | null;
  retention?: PluginBackupsSpec['retention'] | null;
  databases?: string[] | null;
  nextBackupAt?: string | null;
  lastBackupAt?: string | null;
  busy?: boolean | null;
  backups?: PluginBackupRow[] | null;
}

export const PluginBackupsFragment = `
  configured
  schedule { enabled frequency time weekday timezone }
  retention { daily weekly monthly }
  databases
  nextBackupAt
  lastBackupAt
  busy
  backups { id status trigger requestedAt bytes databases requestedBy error }
`;

/** "12.4 MB" */
export const sizeLabel = (bytes?: number | null) => {
  if (bytes == null) return '';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let n = bytes;
  let u = 0;
  while (n >= 1024 && u < units.length - 1) {
    n /= 1024;
    u++;
  }
  return `${n >= 10 || u === 0 ? Math.round(n) : n.toFixed(1)} ${units[u]}`;
};

/** The settings input of the spec - only what the spec sets (the API keeps
    the rest as it is). */
export const settingsOfSpec = (spec: PluginBackupsSpec) =>
  Object.fromEntries(
    Object.entries({
      schedule: spec.schedule,
      retention: spec.retention,
      databases: spec.databases,
      target: spec.target,
    }).filter(([, v]) => v !== undefined),
  );
