import { posix } from 'path';

/**
 * What `gcli lambda:create|update` zips for an `uploadAsZip` lambda.
 *
 * `**` skips dotfiles on purpose: `.git`, `.env`, `.npmrc` (tokens) never
 * leave the machine. `.well-known/` is the exception: a public web standard
 * (RFC 8615 - security.txt, assetlinks.json, apple-app-site-association)
 * that a static site must be able to ship. It is added back wherever it
 * sits, outside node_modules and .git; `.gignore` still excludes it.
 * Until 1.8.284 it was silently left out (lambforge.app, 2026-11-25).
 *
 * Shell scripts and the build script go in as executable whatever the disk
 * says: the platform runs `./build.sh`, and Windows has no execute bit.
 */
export interface ArchiveGlob {
  pattern: string;
  options: { ignore: string[]; dot?: boolean; cwd?: string };
  /** of the entries in the zip; none = as on the disk */
  data?: { mode: number };
}

const EXECUTABLE = 0o755;

/** A path as a glob knows it: `/` on every system, no `./` in front. */
const globPath = (path: string): string =>
  posix.normalize(path.replace(/\\/g, '/'));

export const archiveGlobs = (
  ignore: string[],
  { script, cwd }: { script?: string; cwd?: string } = {},
): ArchiveGlob[] => {
  const skip = ['.gcache/**', ...ignore];
  const at = cwd ? { cwd } : {};
  const build = script ? globPath(script) : '';
  const executable = [
    '**/*.sh',
    ...(build && !build.endsWith('.sh') ? [build] : []),
  ];
  return [
    { pattern: '**', options: { ignore: [...skip, ...executable], ...at } },
    ...executable.map((pattern) => ({
      pattern,
      options: { ignore: skip, ...at },
      data: { mode: EXECUTABLE },
    })),
    {
      pattern: '**/.well-known/**',
      options: {
        dot: true,
        ignore: ['**/node_modules/**', '**/.git/**', ...skip],
        ...at,
      },
    },
  ];
};
