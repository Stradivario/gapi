# marketplace-apps - an app in the marketplace, from its repository

**Status:** built 2027-01-02. Feature slug `marketplace-apps`. Canonical doc:
graphql-server-lambdas `docs/features/marketplace-apps.md` (what an app is, how
it is installed); the plan is graphql-server
`docs/plans/102-marketplace-for-everybody.md`, steps 1 and 2.

An app is described under `marketplace:` in the `lambforge.yaml` at the root of
its repository, and three commands check it, send a version and say what became
of it. Nobody approves, rejects or answers from here: that is a person's act in the
dashboard.

## Commands

| Command | Does | Network |
|---|---|---|
| `gcli marketplace:check [path]` | the schema, the server's rules, and that every `from` is a lambda of this repository; exit 1 on a mistake | none, no sign-in |
| `gcli marketplace:submit [path] --try <project> [-p]` | the same check, then `proposeMarketplaceApp` | reads the project's name, writes the version |
| `gcli marketplace:status [-p] [--json]` | `marketplaceAppReleases`: version, state, trial project, the conversation about the newest version | read-only |

## How it works

- **Which file**: the `lambforge.yaml` at the git root above `path`, found as
  `gcli validate` does (`repoRoot` + `discover`). A `marketplace:` elsewhere is a
  warning of `gcli validate`.
- **Shape = the manifest.** The section is sent as it is, after `!env` / `!switch`
  / `!if`; the server keeps taking the same object and puts the publisher's
  project in itself.
- **Check** (`app.ts`): first the shape by `lambforge.schema.json` (unknown key =
  warning). Only when that is right, `manifestProblem` and the lambdas: the rules
  may then rely on the types.
- **`manifestProblem`** (`manifest.ts`) is a copy of the server's. KEEP IN SYNC
  with graphql-server-lambdas `src/app/marketplace-apps/manifest.ts`.
- **`from`**: compared with `function.name` of every `lambforge.yaml` here. A
  repository without a single lambda has nothing to compare with, so the server
  says it.
- **`license`** is required: the day it was written and its text. Whoever installs
  accepts it, and again when its day changes. The server refuses another text
  under the same day, which only it can know.
- **Which project**: as every changing command ([project-guard](project-guard.md)),
  looked for from the repository root. The server refuses a project that does
  not publish this app.
- **State**: the server's word (`waiting`, `changes-asked`, `approved` = "for
  everybody", `rejected`, `replaced`); `--json` gives it as it is, with
  `appState` and `notes`. Under the table: for the newest version of an app what
  was said, and why the app is withdrawn or stopped. Needs the server of step 2.

## Files

- `src/commands/marketplace/` - `index.ts`, `app.ts` (find and check),
  `manifest.ts` (the rules), `check.ts`, `submit.ts`, `status.ts`
- `src/services/marketplace-api.ts` - the two operations
- `src/schema/lambforge.schema.json` - `marketplace` and its definitions

## Test

`npx jest --coverage=false test/marketplace.spec.ts`. By hand, safe:
`gcli marketplace:check` in the Meet or Home repository.

## Debug

| They see | Look at |
|---|---|
| `There is no .../lambforge.yaml` | the folder is not in the repository, or its root has no file |
| `no lambforge.yaml here has a lambda "x"` | `from` is `function.name`, not the folder |
| `This project does not publish "x"` | the `Project:` line above it: another project was picked |
| `license: the day it was written and its text` | the day is not in quotes (YAML makes it a date), or there is no text |
| `The licence of <day> had another text` | give the new text its own `license.version` |
| `x 1.0.0 is already there` | raise `version`; a sent one never changes |
| `Cannot query field "state"` | the server is older than this gcli |
| `ci-token-missing-scope` | the key needs `plugin:write` to send, `plugin:read` for the status |

## Known limits

- An answer to Lambforge is written in the dashboard: the server takes it from a
  person, not from a key.
- A lambda that another repository deploys counts as a mistake in `from`.
