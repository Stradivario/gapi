# setup-command

**Since:** 2026-12-28 · **Code:** `src/commands/setup/`

One command on Linux, macOS and Windows gives Claude Code everything it needs
for Lambforge. It needs Node.js 22+ and nothing else:

    npx -y @gapi/gcli@latest setup

| Part | What it does | Leave out |
|---|---|---|
| gcli | installs it for the whole machine, or updates an older one | `--no-gcli` |
| skill | saves the files of https://lambforge.com/skills/ in `skills/lambforge` | `--no-skill` |
| Claude Code | adds the MCP server `lambforge` for the user | `--no-mcp` |
| sign-in | `gcli login`, when nobody is signed in | `--no-login`, `--no-browser` |

`--claude-dir <dir>` chooses the folder of Claude Code. Without it: the one in
`CLAUDE_CONFIG_DIR`, else `~/.claude`.

## Rules

- **Run it again to update.** What is already good is left alone and is no error.
- **A part that fails does not stop the others.** It says why and what to do; the
  command ends with the names of what is left and exit code 1.
- The sign-in is last: it waits for a person and nothing before it needs an account.
- What the person made themselves stays: a gcli built by hand (its version is not
  a number), a skill folder that is a link, own files in it, an MCP server
  of another command under our name.
- The skill is saved when every file has arrived. Topics that are no longer
  in `files.txt` are removed; a file counts as ours by its first line, `# Lambforge skill`.
- `ownEnvironment` takes the folders of npx out of `PATH`: inside `npx` there is always
  a `gcli`, and it is gone a moment later.
- Commands go through the shell (`run$`), because on Windows npm, gcli and claude are
  `.cmd` files. Only fixed text, npm's version number and the hidden `--from` get in.
- Windows: the MCP server is `cmd /c gcli mcp:start`. An older `gcli` alone cannot
  start there and is replaced.
- `~/.claude` given by name is the default: with `CLAUDE_CONFIG_DIR` set, even to
  that folder, Claude Code keeps its settings inside it and not next to it.

## Test

- `npx jest --coverage=false test/setup-command.spec.ts`
- For real: `.github/workflows/setup.yml` runs `test/setup.e2e.mjs` on Linux, macOS and
  Windows with Node 22 and 24, on every change of gcli: npm, the live skill files, Claude
  Code, the MCP server answering. Here: with `HOME` and `NPM_CONFIG_PREFIX` set to
  empty folders. The approval in the browser needs a person.

## Debug

- "that folder is not in your PATH": `npm prefix -g` names it.
- Claude Code does not show the tools: close it and start it again; `claude mcp list`.

Quoted on the home page, in the docs and in the skill (gql-fission,
`lambforge-agent-skill`): change them with the flags.
