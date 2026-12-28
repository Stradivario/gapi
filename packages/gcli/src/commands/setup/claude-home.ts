import { homedir } from 'os';
import { join, resolve } from 'path';

/** Where Claude Code keeps what it knows for this person. */
export interface ClaudeHome {
  dir: string;
  /** Its settings with the MCP servers. */
  settings: string;
  /** Tells `claude` about a folder that is not the usual one. */
  env: { CLAUDE_CONFIG_DIR?: string };
  /** `claude` alone does not look there: it has to be started with `env`. */
  mustBeNamed: boolean;
}

const fromTilde = (dir: string): string =>
  /^~(?=$|[\\/])/.test(dir) ? join(homedir(), dir.slice(1)) : dir;

/** `--claude-dir`, else the folder Claude Code uses here, else `~/.claude`. */
export const claudeHome = (chosen?: string): ClaudeHome => {
  const usual = join(homedir(), '.claude');
  const inUse = process.env.CLAUDE_CONFIG_DIR;
  const dir = resolve(fromTilde(chosen || inUse || usual));
  // the usual folder by its name is not the same to Claude Code: it would
  // keep the settings inside it, and not next to it
  const isUsual = dir === usual && !inUse;
  return {
    dir,
    settings: join(isUsual ? homedir() : dir, '.claude.json'),
    env: isUsual ? {} : { CLAUDE_CONFIG_DIR: dir },
    mustBeNamed: !isUsual && dir !== (inUse && resolve(inUse)),
  };
};
