import { spawn } from 'child_process';
import { homedir } from 'os';
import { Observable } from 'rxjs';

export interface Ran {
  code: number;
  output: string;
}

/** Below a person's home as people write it. */
export const short = (path: string): string =>
  path.startsWith(homedir()) ? `~${path.slice(homedir().length)}` : path;

/** npx puts its own copy of gcli first in PATH: what is found there is gone
    with this command, it is not what Claude Code will start. */
const ONLY_NOW = /[\\/]_npx[\\/]|[\\/]node_modules[\\/]\.bin[\\/]?$/;

/** The environment of the person's own terminal. */
export const ownEnvironment = (
  env: NodeJS.ProcessEnv = process.env,
  separator = process.platform === 'win32' ? ';' : ':',
): NodeJS.ProcessEnv =>
  Object.fromEntries(
    Object.entries(env).map(([name, value]) => [
      name,
      // Windows calls it "Path"
      name.toUpperCase() === 'PATH'
        ? value
            .split(separator)
            .filter((dir) => !ONLY_NOW.test(dir))
            .join(separator)
        : value,
    ]),
  );

/**
 * A command line as the person would type it, with all it says. Through the
 * shell: on Windows npm, gcli and claude are .cmd files, and node starts those
 * no other way. So never with text from outside in it.
 */
export const run$ = (
  commandLine: string,
  env: NodeJS.ProcessEnv = {},
): Observable<Ran> =>
  new Observable<Ran>((subscriber) => {
    let output = '';
    const child = spawn(commandLine, {
      shell: true,
      env: { ...ownEnvironment(), ...env },
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    const keep = (chunk: Buffer) => {
      output += chunk;
    };
    child.stdout.on('data', keep);
    child.stderr.on('data', keep);
    child.on('error', (e) => subscriber.error(e));
    child.on('close', (code) => {
      subscriber.next({ code: code ?? 1, output: output.trim() });
      subscriber.complete();
    });
    return () => child.kill();
  });
