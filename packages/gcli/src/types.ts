import { homedir } from 'os';

export type Unboxed<T> = T extends (infer U)[] ? U : T;

export const mainDirectory = [homedir(), '.graphql-server'].join('/');
/** The sign-in of this machine - see `services/session.ts`. */
export const sessionFile = [mainDirectory, 'session.json'].join('/');
/** Of gcli before 1.9, removed at the next login. */
export const legacyLoginFiles = [
  'token',
  'refresh',
  'key',
  'generation-time',
  'url',
  'upload-url',
].map((name) => [mainDirectory, name].join('/'));

export const projectDirectory = [mainDirectory, 'project'].join('/');

// Local AI runner credentials (id, name, token) - see `gcli runner:start`.
export const runnerDirectory = [mainDirectory, 'runner.json'].join('/');

// Local workspaces registered on this machine, keyed by directory - see
// `gcli workspace:start`.
export const workspacesDirectory = [mainDirectory, 'workspaces.json'].join('/');
