import { spawn } from 'child_process';

import { Logger } from '~/services/log';

import {
  BackendOptions,
  describeBackends,
  resolveBackends,
} from './adapters/spec';
import { forgetRunner, readSavedRunner, saveRunner } from './config';
import {
  assertSystemdAvailable,
  buildUnit,
  DEFAULT_SERVICE_NAME,
  resolveGcliCommand,
  RUNNER_AUTH_EXIT_CODE,
  SystemdUserService,
  unitPath,
} from './daemon';
import { resolveOllamaUrl } from './ollama';
import { resolveRunner } from './start';

interface InstallOptions extends BackendOptions {
  name?: string;
  token?: string;
  wsUrl?: string;
  reset?: boolean;
  service?: string;
  dryRun?: boolean;
}

/**
 * `gcli runner:daemon:install` - run the runner as a systemd user service.
 * The runner identity is resolved NOW (interactively, with the gcli login
 * session) and saved to ~/.graphql-server/runner.json, so the service only
 * runs `runner:start` and the unit file never contains the token.
 */
export const install = async (cmd: InstallOptions) => {
  assertSystemdAvailable();
  const serviceName = cmd.service || DEFAULT_SERVICE_NAME;

  const { command, warning } = resolveGcliCommand();
  if (warning) {
    Logger.warn(warning);
  }
  // Several backends: saved (with their keys) in the 0600 runner.json, which
  // `runner:start` reads - never in the unit. One Ollama: --ollama as before,
  // resolved here because the service won't see this shell's OLLAMA_HOST.
  const backends = cmd.backend?.length ? resolveBackends(cmd) : undefined;
  const execStart = [
    ...command,
    'runner:start',
    ...(backends ? [] : ['--ollama', resolveOllamaUrl(cmd.ollama)]),
    ...(cmd.wsUrl ? ['--wsUrl', cmd.wsUrl] : []),
  ];
  const unit = buildUnit({ serviceName, execStart });

  if (cmd.dryRun) {
    Logger.info(`Would write ${unitPath(serviceName)}:`);
    console.log(unit);
    return;
  }

  if (cmd.token) {
    if (cmd.reset) {
      await forgetRunner();
    }
    await saveRunner({
      id: '(from --token)',
      name: cmd.name ?? '',
      token: cmd.token,
      wsUrl: cmd.wsUrl,
    });
  } else {
    // Registers with the gcli login session if this machine has no runner yet.
    await resolveRunner({ name: cmd.name, reset: cmd.reset });
  }
  const runner = await readSavedRunner();
  if (runner) {
    // Re-installing without --backend goes back to one Ollama: drop stale ones.
    delete runner.backends;
    await saveRunner(backends ? { ...runner, backends } : runner);
  }
  if (backends) {
    Logger.info(
      `Backends saved to the runner config: ${describeBackends(backends)}`,
    );
  }

  const systemd = new SystemdUserService(serviceName);
  const path = await systemd.install(unit);
  Logger.success(
    `Runner "${runner?.name || runner?.id}" installed as systemd user service ${serviceName} (${path}) and started.`,
  );
  Logger.info(
    `Status: gcli runner:daemon:status   Logs: gcli runner:daemon:logs`,
  );
  if (!(await systemd.lingerEnabled())) {
    Logger.warn(
      'It stops when you log out and starts at your next login. To keep it running ' +
        `and start it at boot: sudo loginctl enable-linger ${process.env.USER ?? '$USER'}`,
    );
  }
};

export const uninstall = async (cmd: { service?: string }) => {
  assertSystemdAvailable();
  const serviceName = cmd.service || DEFAULT_SERVICE_NAME;
  const path = await new SystemdUserService(serviceName).uninstall();
  Logger.success(
    `Stopped and removed ${serviceName} (${path}). The runner itself is still registered - ` +
      '`gcli runner:delete` revokes it.',
  );
};

const installedService = (cmd: { service?: string }) => {
  assertSystemdAvailable();
  const serviceName = cmd.service || DEFAULT_SERVICE_NAME;
  const systemd = new SystemdUserService(serviceName);
  if (!systemd.installed()) {
    throw new Error(
      `The ${serviceName} service is not installed - run \`gcli runner:daemon:install\` first.`,
    );
  }
  return { serviceName, systemd };
};

/**
 * After start/restart: a runner Lambforge refuses exits within a second
 * (status 78), so wait briefly and report that instead of "started".
 */
export const reportStarted = async (
  serviceName: string,
  systemd: SystemdUserService,
  settleMs = 2000,
) => {
  await new Promise((resolve) => setTimeout(resolve, settleMs));
  const { active, exitStatus } = await systemd.outcome();
  if (active) {
    Logger.success(`${serviceName} is running. Logs: gcli runner:daemon:logs`);
    return;
  }
  if (exitStatus === RUNNER_AUTH_EXIT_CODE) {
    throw new Error(
      `${serviceName} stopped: Lambforge refused this runner's token (deleted, or registered on another server - check ~/.graphql-server/session.json). ` +
        'Re-register it with `gcli runner:daemon:install --reset`.',
    );
  }
  throw new Error(
    `${serviceName} did not stay up (exit status ${exitStatus ?? 'unknown'}). See \`gcli runner:daemon:logs\`.`,
  );
};

export const start = async (cmd: { service?: string }) => {
  const { serviceName, systemd } = installedService(cmd);
  await systemd.start();
  await reportStarted(serviceName, systemd);
};

export const restart = async (cmd: { service?: string }) => {
  const { serviceName, systemd } = installedService(cmd);
  await systemd.restart();
  await reportStarted(serviceName, systemd);
};

export const stop = async (cmd: { service?: string }) => {
  const { serviceName, systemd } = installedService(cmd);
  await systemd.stop();
  Logger.success(
    `${serviceName} stopped. It starts again with your next login (it stays enabled); ` +
      '`gcli runner:daemon:uninstall` removes it.',
  );
};

export const status = async (cmd: { service?: string }) => {
  assertSystemdAvailable();
  const serviceName = cmd.service || DEFAULT_SERVICE_NAME;
  console.log(await new SystemdUserService(serviceName).status());
};

/** Follows the service log (journalctl) until Ctrl+C. */
export const logs = (cmd: { service?: string; lines?: string }) => {
  assertSystemdAvailable();
  const serviceName = cmd.service || DEFAULT_SERVICE_NAME;
  return new Promise<void>((resolve) => {
    spawn(
      'journalctl',
      ['--user', '-u', `${serviceName}.service`, '-f', '-n', cmd.lines || '50'],
      { stdio: 'inherit' },
    ).on('exit', () => resolve());
  });
};
