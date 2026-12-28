/**
 * `gcli setup` for real, on the system this runs on: npm, the live skill
 * files and Claude Code itself. Nobody is signed in.
 *
 *   node test/setup.e2e.mjs <packed gcli .tgz>
 *
 * It installs gcli for the whole machine and writes in the home folder: for
 * CI (.github/workflows/setup.yml), or with HOME and NPM_CONFIG_PREFIX set to
 * empty folders. No dependencies: only node is there.
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

const PACKED = resolve(process.argv[2]);
const TIMEOUT_MS = 180_000;

const say = ({ status, stdout, stderr, error }, what) => {
  const output = `${stdout ?? ''}${stderr ?? ''}`;
  console.log(`\n$ ${what}\n${output}`);
  assert.equal(status, 0, `${what}: ${error?.message ?? output.slice(-600)}`);
  return output;
};
/** As typed in a terminal. */
const type = (line, env = {}) =>
  say(
    spawnSync(line, {
      shell: true,
      encoding: 'utf-8',
      timeout: TIMEOUT_MS,
      env: { ...process.env, ...env },
    }),
    line,
  );
const setup = (flags = '') =>
  type(
    `npx -y --package="${PACKED}" gcli setup --no-login --from "${PACKED}" ${flags}`,
  );
const serverIn = (settings) =>
  JSON.parse(readFileSync(settings, 'utf-8')).mcpServers.lambforge;
const skillIn = (dir) => join(dir, 'skills', 'lambforge', 'SKILL.md');

const ask = (id, method, params = {}) =>
  JSON.stringify({ jsonrpc: '2.0', ...(id && { id }), method, params });
/** As an MCP client: the program itself, no shell. */
const tools = ({ command, args }) =>
  say(
    spawnSync(command, args, {
      encoding: 'utf-8',
      timeout: TIMEOUT_MS,
      input: [
        ask(1, 'initialize', {
          protocolVersion: '2025-06-18',
          capabilities: {},
          clientInfo: { name: 'e2e', version: '1' },
        }),
        ask(0, 'notifications/initialized'),
        ask(2, 'tools/list'),
        '',
      ].join('\n'),
    }),
    [command, ...args].join(' '),
  );

try {
  const usual = join(homedir(), '.claude');
  assert.match(setup(), /Lambforge is ready/);
  assert.ok(existsSync(skillIn(usual)), 'the skill is saved');
  assert.match(
    tools(serverIn(join(homedir(), '.claude.json'))),
    /LambforgeLogin/,
  );
  // Claude Code connects only in a folder the person trusts: here it lists it
  assert.match(type('claude mcp list'), /lambforge: .*gcli mcp:start/);
  if (process.platform === 'win32') {
    // the line of the home page, in the PowerShell of a new Windows
    assert.match(
      type('powershell -Command "npx.cmd -y @gapi/gcli@latest --version"'),
      /^\d+\.\d+\.\d+/m,
    );
  }

  assert.match(setup(), /already connected/);

  const other = join(homedir(), 'other claude');
  setup(`--claude-dir "${other}"`);
  assert.ok(existsSync(skillIn(other)), '--claude-dir has the skill');
  assert.ok(serverIn(join(other, '.claude.json')), 'and the MCP server');
  console.log(`\nSETUP E2E OK on ${process.platform}, node ${process.version}`);
} catch (e) {
  // readable without the log
  console.log(`::error::${String(e.message).replace(/\r?\n/g, '%0A')}`);
  process.exitCode = 1;
}
