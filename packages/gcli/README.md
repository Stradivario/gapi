# GCLI - The LambForge Platform CLI

`gcli` is the command-line interface for managing the LambForge platform ecosystem. It provides developers with a unified toolset for infrastructure management, serverless function deployment, AI context integration (MCP), and project configuration.

Whether you are deploying scalable serverless functions, managing cloud environments, or integrating AI capabilities into your workflow, `gcli` is your central control plane.

## Table of Contents

- [Installation](#installation)
- [Authentication](#authentication)
- [Managing Infrastructure](#managing-infrastructure)
- [Serverless Functions (Lambdas)](#serverless-functions-lambdas)
- [AI Integration (Model Context Protocol)](#ai-integration-model-context-protocol)
  - [AI agent skill](#ai-agent-skill)
- [Local AI Models (Ollama runner)](#local-ai-models-ollama-runner)
- [Build System](#build-system)
- [Command Reference](#command-reference)

## Installation

You can install `gcli` using a pre-built binary or via NPM.

### With Claude Code (Linux, macOS, Windows)

One command installs `gcli`, saves the Lambforge skill, connects the MCP server
and signs you in. It needs Node.js 22+. Run it again to update:

```bash
npx -y @gapi/gcli@latest setup
```

| Option | |
|---|---|
| `--claude-dir <dir>` | the folder of Claude Code (default: the one it uses, `~/.claude`) |
| `--no-gcli` | do not install or update gcli |
| `--no-skill` | do not save the skill files |
| `--no-mcp` | do not connect the MCP server |
| `--no-login` | do not sign in |
| `--no-browser` | only print the login link |

### Binary Installation (Linux)

For a standalone installation without Node.js dependencies:

```bash
curl -L "https://github.com/Stradivario/gapi/releases/latest/download/gcli-linux" -o ~/.local/bin/gcli
chmod +x ~/.local/bin/gcli
```

### NPM Installation

To install globally using NPM:

```bash
npm i -g @gapi/gcli
```

### CI/CD Integration

For automated pipelines (e.g., GitHub Actions), you can use `npx` with a long-lived token:

```yaml
# Example Step in GitHub Actions
- name: Deploy with GCLI
  run: npx gcli login --ci --token ${{ secrets.GCLI_AUTH_TOKEN }}
```

Create an API key (an `lfk_` key) with only the permissions the pipeline needs - in the dashboard (Project → API keys) or with gcli:

```bash
gcli token:scopes                                        # every permission and the commands it allows
gcli token:create deploy --all-deploy                    # lambda:read/deploy/create + environment:read/write
gcli token:create deploy-api --scope lambda:deploy --lambda api
gcli token:create billing-export --scope billing:read    # for project:bill / project:cost from a server
gcli token:create support-bot --scope agents:session --agent Tutor
gcli token:list                                          # kind: api key (lfk_) or legacy token, scopes, limits, status
gcli token:update mathira-server --add-scope billing:read  # same key, new permissions (also --remove-scope, --scope, --name, --lambda/--all-lambdas, --agent/--all-agents)
gcli token:revoke <id>                                   # final
```

The key is printed once - put it in your CI secrets (`GCLI_AUTH_TOKEN`) or your server's environment, never in a repository. Older JWT CI tokens show as `legacy token` in `token:list`; replace them with an API key. Every project command has a permission:

| Permission | Commands |
|---|---|
| Lambdas: read / deploy / create / delete | `lambda:get/list/log/build:log/test`, `lambda:update`, `lambda:create`, `lambda:delete` |
| Environments: read / write / delete | `environment:list/get`, `environment:create/update`, `environment:delete` |
| Schedules: read / write | `cron:list`, `cron:create/delete` |
| RabbitMQ: read / install / uninstall | `rabbitmq:list`, `rabbitmq:create`, `rabbitmq:delete` |
| Queues: declare | `queue:declare` |
| Queue triggers: read / manage | `mq-trigger:list`, `mq-trigger:create/update/delete`, `mq-trigger:apply` (from `lambforge.yaml`) |
| Domains: read / manage | `domain:list`, `domain:apply` (and the `domains:` section every deploy applies) |
| Plugins: read / install | `plugin:list/installed`, `plugin:install/uninstall`, `plugin:backups`, `plugin:backup-now`, `marketplace:status` (read), `marketplace:submit` (install) |
| Clusters: read / scale / create / tear down / kubeconfig | `cluster:list/status/health/scale-events/cost`, `cluster:scale/autoscale/multi-node/single-node/load-balancer/apply`, `cluster:create/apply`, `cluster:teardown`, `cluster:kubeconfig`, `cluster:attach/nodes/pause/resume/detach` (your own machines, admin), `cluster:reset-machine`, `cluster:talosconfig` |
| Billing: read | `project:bill`, `project:cost`, `project:invoices`, `project:bill:csv` |

A token can also be limited to some lambdas (lambda, schedule and queue-trigger commands). Typical tokens: *Deploy only* (`lambda:update`), or *DevOps (clusters)* for an infra repo that runs `gcli cluster:apply`. A command the token may not run fails with `ci-token-missing-scope: <operation> needs <permission>`. `runner:*` and `project:list` are personal and not available to CI tokens.

## Authentication

Before interacting with the platform, you must authenticate. A person logs in through the browser, CI with an API key.

```bash
# Through the browser: prints a link + code, opens the browser and waits
gcli login
gcli login --no-browser        # headless: only print the link, open it on any device

# With the one-time code from Profile -> CLI (works once, for five minutes)
gcli login --token 'lfgo_...'

# CI/CD: an API key of the project
gcli login --ci --token 'lfk_...'
```

The browser login is approved on lambforge.com: when you are not signed in,
the sign-in page opens and the terminal continues as soon as you are. The
sign-in is kept in `~/.graphql-server/session.json`, readable by you alone, and
renews itself. It ends after 30 unused days, when you end it in Profile ->
Active sessions, or with a new password: then run `gcli login` again.
`gcli mcp:start` without a login serves a single `LambforgeLogin` tool that
gives your AI agent the link to show you.

## Managing Infrastructure

`gcli` organizes resources into **Projects** and **Environments**.

### Project Context

To avoid repeating the project ID in every command, set a default project context:

```bash
# List available projects
gcli project:list

# Set the active project
gcli project:use 'my-project-id'

# Clear the active project
gcli project:clear
```

**Pin the project in the repository (recommended).** A `project` block in a
`lambforge.yaml`, usually at the repository root, wins over
`gcli project:use` for that folder and every folder below it:

```yaml
project:
  id: 6a12645b8612c3960bff2e3e
  name: legends   # checked against the real project before any change
```

Order: `--project`, then the nearest `lambforge.yaml` with `project`, then
`gcli project:use`. Commands that change something print
`Project: <name> (<id>) - from <where>`. They stop if `--project` is not the
folder's project, or if `project.name` does not match; add `--force-project`
when you really mean it. `lambda:create` asks before creating in a project
that came only from `gcli project:use` (pass `--yes` in CI).

### Environments

Manage deployment targets (e.g., development, staging, production) directly from the CLI.

```bash
# List environments
gcli environment:list

# Create a new environment
gcli environment:create --name 'staging' --minCpu 100 --maxCpu 500 --minMemory 128 --maxMemory 512

# Get environment details
gcli environment:get --name 'staging'

# Target an environment at a private cluster instead of the shared one
# (omit --clusterId to use the shared cluster - the default). Immutable
# after creation.
gcli environment:create --name 'staging' --clusterId '<clusterId>'

# Resize it, or remove it
gcli environment:update --name 'staging' --maxCpu 800 --maxMemory 1024
gcli environment:delete --name 'staging'
```

### Private Clusters

A project isn't limited to the shared cluster - it can provision its own private, single-tenant Talos cluster on Hetzner (gated by your plan's entitlements). Environments, RabbitMQ brokers, and plugins can each independently target the shared cluster or any of a project's private clusters.

```bash
# Provision a cluster (runs in the background - takes several minutes)
gcli cluster:create --name 'prod' --imageId '<hcloud-image-id>' \
  --serverType 'cpx22' --location 'nbg1' --workers 2

# Same, but block until it's ready (or errors) instead of returning immediately
gcli cluster:create --spec cluster.yaml --wait

# List every cluster this project has (it may have several - dev/stage/prod)
gcli cluster:list

# Download a ready cluster's kubeconfig
gcli cluster:kubeconfig --cluster '<clusterId>' --output ./kubeconfig.yaml

# Tear one down
gcli cluster:teardown --cluster '<clusterId>' --wait
```

Scale, reshape and watch a cluster (the same operations as the dashboard's
cluster page). Changes run in the background; `--wait` blocks until the
cluster is `ready` again. `--clusterName <name>` works instead of
`--cluster <id>` everywhere.

```bash
# Health, load, autoscaling and open issues of every cluster (or one)
gcli cluster:status [--cluster '<clusterId>']      # a header + CPU/memory bars per cluster
gcli cluster:health --cluster '<clusterId>'        # dashboard: meters, nodes, issues
gcli cluster:health --cluster '<clusterId>' --watch     # redraw every 30 s (--watch 10 = 10 s)
gcli cluster:health --cluster '<clusterId>' --json      # the data, for scripts
gcli cluster:scale-events --cluster '<clusterId>'  # manual + autoscaler history
gcli cluster:cost                                  # month-to-date + monthly estimate

```

`cluster:health` draws the cluster as a dashboard. Each meter says what its
percentage is of: a virtual cluster is measured against the size you gave
it, and its live usage comes from its host (`(host)`):

```
instance-stage  ● healthy  6 CPU · 12 GiB, cluster size · agent 0.12.0 · 21s ago
──────────────────────────────────────────────────────────────────────────
CPU requested  █████████░░░░░░░░░░░   45%    2.7 of 6 CPU
CPU used       ███▌░░░░░░░░░░░░░░░░   18%    1.1 of 6 CPU     (host)
Mem requested  ████████░░░░░░░░░░░░   40%    4.8 of 12 GiB
Mem used       ███████░░░░░░░░░░░░░   35%    4.2 of 12 GiB    (host)

Pods 51 · pending 0 · runtime ✔ ready · prometheus ✔ ready

✔  No issues
```

```bash
# Attach a machine you own (booted from the Talos ISO, on this network) as an
# extra worker - its install disk is WIPED (feature self-managed-nodes, admin)
gcli cluster:attach --cluster '<clusterId>' --node-ip 192.168.1.50 --name home-1 --disk /dev/nvme0n1 [--pool home] [--reserved]
gcli cluster:reset-machine --cluster '<clusterId>' --name home-1 --node-ip 192.168.1.50   # back to maintenance mode (after detach)
gcli cluster:talosconfig --cluster '<clusterId>' -o talosconfig --ttl 60                    # short-lived talosconfig (mode 600)
gcli cluster:nodes --cluster '<clusterId>'
gcli cluster:detach --cluster '<clusterId>' --name home-1

# Worker nodes (1-10, billed per node-hour) and control planes (1, 3 or 5)
gcli cluster:scale --cluster '<clusterId>' --workers 3 --wait
gcli cluster:scale:control-planes --cluster '<clusterId>' --count 3 --wait

# Topology: dedicated workers (needed for autoscaling) or back to one node
gcli cluster:multi-node --cluster '<clusterId>' --workers 2 --wait
gcli cluster:single-node --cluster '<clusterId>' --wait

# Autoscaling - only the flags you pass change
gcli cluster:autoscale --cluster '<clusterId>' --enable --min 2 --max 6
gcli cluster:autoscale --cluster '<clusterId>' --cpuUp 75 --cpuDown 25 --cooldown 20
gcli cluster:autoscale --cluster '<clusterId>' --disable

# Load balancer (billed per hour while enabled)
gcli cluster:load-balancer --cluster '<clusterId>' --enable --wait
```

#### Declarative clusters (`cluster:apply`)

Write the cluster you want in the `cluster:` section of `lambforge.yaml`
(or a standalone `cluster.yaml`) and let `cluster:apply` make it so: it
creates the cluster when it doesn't exist, then applies topology, workers,
control planes, the load balancer and autoscaling - one change at a time,
waiting for the cluster to be ready between them. Keys you leave out are
left as they are.

```yaml
cluster:
  name: prod
  # needed only to create it
  imageId: <hcloud-image-id>
  serverType: cpx22
  location: nbg1
  # desired state
  singleNode: false        # true = one node runs everything (cheapest, dev/stage)
  workers: 3               # 1-10; only the initial size while autoscale is enabled
  controlPlanes: 1         # 1, 3 or 5
  loadBalancer: true
  autoscale:
    enabled: true          # needs singleNode: false
    minWorkers: 2
    maxWorkers: 6
    cpuScaleUpPercent: 70  # scale up above this (of allocatable)
    memScaleUpPercent: 70
    cpuScaleDownPercent: 30
    memScaleDownPercent: 30
    samplesToScale: 3      # consecutive readings before acting
    cooldownMinutes: 15
```

```bash
gcli cluster:apply --dry-run     # print the plan, change nothing
gcli cluster:apply               # apply it
gcli cluster:apply --yes         # also steps that remove capacity or the LB IP
gcli cluster:apply --spec cluster.yaml
```

Steps that remove capacity or release the load balancer's IP (going back to
`singleNode: true`, `loadBalancer: false`) are skipped unless you pass
`--yes`. Nodes and the load balancer are billed per started hour.

#### Virtual clusters

A virtual cluster has its own Kubernetes API and Fission but no servers: it
runs in one namespace of the shared Lambforge cluster, or of one of your
private clusters, and is ready in about two minutes. Everything else
(environments, lambdas, `--clusterName`, `cluster:kubeconfig`,
`cluster:teardown`) works the same as for a private cluster; scaling
commands don't apply.

Its lambdas are served on a platform subdomain (`https://vc-<id>.lambforge.com`,
shown in the `router` column of `cluster:list`) at no extra cost. A
**dedicated load balancer** gives its router an IP of its own, billed per
started hour like any load balancer; the subdomain keeps working.
`cluster:kubeconfig` gives you admin access through
`https://k-<id>.lambforge.com` (the `api` column).

```bash
gcli cluster:create --virtual --name dev                  # on the shared cluster
gcli cluster:create --virtual --name stage --host prod    # on your private cluster "prod"
gcli cluster:create --virtual --name demo --dedicated-lb  # with its own IP
gcli cluster:load-balancer --cluster <id> --enable        # add the dedicated LB later
gcli cluster:load-balancer --cluster <id> --disable       # release it (subdomain stays)
```

```yaml
cluster:
  name: dev
  provider: vcluster
  host: prod          # optional - omitted = the shared cluster
  loadBalancer: true  # optional - dedicated LB; cluster:apply adds/removes it
```

`cluster:apply` creates the virtual cluster (with the load balancer if set)
and later adds or removes the dedicated load balancer when `loadBalancer`
changes; removing it is skipped unless you pass `--yes`.

### Cost optimization (right-sizing, sleep schedules, savings)

```bash
# What each lambda really uses next to what it reserves, and the right size
gcli lambda:resources                      # every lambda (7 days of data)
gcli lambda:resources -n api               # one lambda
gcli lambda:resources -n api --auto        # keep it sized automatically
gcli lambda:resources -n api --fixed       # back to recommendations only

# The same for marketplace plugins; --apply reserves the recommended values
gcli plugin:resources
gcli plugin:resources -n redis-plugin --apply
gcli plugin:auto-grow redis-plugin --off   # volume only warns at 80/90 % full

# Sleep schedules: named working hours that lambdas follow
gcli sleep-schedule:list                   # name, hours, days, tz, paused, state, lambdas
gcli sleep-schedule:set working-hours --days mon-fri --wake 08:00 --sleep 20:00 --timezone Europe/Sofia
gcli sleep-schedule:set working-hours --pause   # its lambdas stay awake (--resume)
gcli sleep-schedule:sleep working-hours    # asleep now, until its next wake time
gcli sleep-schedule:wake working-hours     # awake now, until its next sleep time
gcli sleep-schedule:delete working-hours   # refused while lambdas follow it

gcli project:savings                       # what the platform saved this month

# The bill (amounts as you pay them, in the bill's currency; an API key needs billing:read)
gcli project:bill                          # this month: sections, included vs used, month to date, forecast, spend limit
gcli project:bill --month 2026-11 --rows   # a past month, every item
gcli project:cost --daily --from 2026-12-01 --fill-days   # per day, a column per section (max 400 days)
gcli project:cost --monthly --months 12    # per month, with the invoice status
gcli project:invoices                      # number, period, status, total, PDF link
gcli project:bill:csv --group-by service --out bill.csv   # day | month | section | service

# Private Talos clusters
gcli cluster:pod-placement -c <id> --mode fill    # pack machines (spread = emptiest machine)
gcli cluster:autoscale -c <id> --no-replace-cheaper
```

A recommendation is printed as `scaleOptions` lines for `lambforge.yaml`: a
deploy from the yaml sets the reserved CPU / memory, so put them there - or
use `--auto`: the platform then sizes the lambda itself (at most once a day)
and a deploy keeps its sized `minCpu` / `minMemory` (never above the yaml's
max), taking everything else from the yaml. Every command takes `--json`.

A lambda follows a sleep schedule through `scaleOptions.sleepSchedule:
<name>` in its `lambforge.yaml` (or `--sleepSchedule <name>` on
`lambda:create` / `lambda:update`; `''` = always on). Outside the schedule's
hours the lambda scales to 0 and its first request wakes it (a cold start);
when the hours start it gets its own `minScale` back. Plugins keep running.
It only matters for `executorType: newdeploy` with `minScale >= 1`, and the
server refuses a name the project has no schedule for - create it with
`sleep-schedule:set` first. `set` changes only the flags given, so
`sleep-schedule:set <name> --sleep 22:00` keeps the rest.

### RabbitMQ Brokers

A project may have several RabbitMQ brokers, each optionally scoped to one of its private clusters.

```bash
# Provision a broker on the shared cluster
gcli rabbitmq:create --spec rabbitmq.yaml

# Provision a broker on a private cluster instead
gcli rabbitmq:create --spec rabbitmq.yaml --cluster '<clusterId>'

gcli rabbitmq:list
gcli rabbitmq:delete --id '<brokerId>'
```

`rabbitmq.yaml`:

```yaml
name: events-broker
description: Async event bus for order processing
user: admin
password: <secret>
region: EU_CENTRAL
storage:
  enabled: true
  size: SMALL
```

### Message-Queue Triggers

A trigger runs a lambda for every message on a RabbitMQ queue (and can publish the response and failures to other queues).

```bash
gcli mq-trigger:create --name orders --lambda order-handler \
  --request-topic orders --response-topic orders-done --error-topic orders-failed \
  --broker '<brokerId>'            # see rabbitmq:list; needed when brokers share queue names
gcli mq-trigger:update --name orders --max-replicas 5 --threshold 20   # only the flags you pass change
gcli mq-trigger:list
gcli mq-trigger:delete --name orders
```

Scaling flags: `--max-retries`, `--cool-down-period`, `--polling-interval`, `--min-replicas`, `--max-replicas`, `--threshold` (messages per replica).

Queues and triggers can also live in `lambforge.yaml`, next to the lambda they belong to, and be applied on every deploy (both commands are safe to run again):

```yaml
queues:
  broker: events-broker        # broker name or id; leave out when the project has one broker
  declare: [orders, orders-done, orders-failed]

triggers:
  mq:
    - name: orders
      # lambda: order-handler  # default: this file's function.name
      requestTopic: orders
      responseTopic: orders-done
      errorTopic: orders-failed
      maxRetries: 2
      minReplicas: 0
      maxReplicas: 3
      threshold: 20
```

```bash
gcli queue:declare                       # declares queues.declare; skips the ones the broker has
gcli queue:declare -n orders -n orders-done --broker events-broker   # or by flag
gcli mq-trigger:apply                    # creates the missing triggers, updates the others; never deletes
```

How a message is handled: the trigger calls the lambda over HTTP with the message as the request body. A 2xx answer publishes the lambda's response to `responseTopic` and removes the message. Anything else is retried `maxRetries` times right away, then the error goes to `errorTopic` and the message stays unacknowledged (it comes back when the trigger's pod restarts). A lambda that must not be re-run forever answers 200 and reports the failure in its response.

### Marketplace Plugins

Plugins (Redis, MongoDB, NATS, FalkorDB, ...) can be installed on the shared cluster or on any private cluster - the same plugin can be installed on several clusters at once.

```bash
gcli plugin:list                                  # browse the catalog
gcli plugin:install --name 'redis-plugin'          # installs on the shared cluster
gcli plugin:install --name 'redis-plugin' --cluster '<clusterId>'
gcli plugin:installed                              # what's installed, and where
gcli plugin:uninstall --name 'redis-plugin' --cluster '<clusterId>'
```

MongoDB versions: MongoDB is installed with an exact version, never
"latest": 8.0.40 (the default), 7.0.50 or 9.0.9. On a cluster whose
machines have no AVX (the free sandbox) only 6.0.19, our own build, runs.
The version is fixed after install, and `plugin:installed` shows it.

```yaml
plugin:
  name: mongodb-plugin
  version: "8.0.40"
```

```bash
gcli plugin:install --name mongodb-plugin --plugin-version 9.0.9
```

MongoDB backups: set the schedule in `lambforge.yaml` (applied by
`plugin:install`), list the backups and start one. Restores are done in the
dashboard only (owner or admin).

```yaml
plugin:
  name: mongodb-plugin
  backups:
    schedule: { enabled: true, frequency: DAILY, time: "03:00", timezone: Europe/Sofia }
    retention: { daily: 7, weekly: 4, monthly: 12 }
```

```bash
gcli plugin:install --spec lambforge.yaml
gcli plugin:backups                                # schedule + backups
gcli plugin:backup-now                             # starts one in the background
```

## Serverless Functions (Lambdas)

The core of the platform is its serverless compute capability. `gcli` streamlines the entire lifecycle of a lambda function.

### Creating a Function

You can create a function from a local file, a specification, or inline code.

```bash
# Create from local source files (Recommended)
gcli lambda:create --name 'my-function' \
  --route '/api/v1/my-function' \
  --file ./index.ts \
  --package ./package.json

# Create with inline code (Quick testing)
gcli lambda:create --name 'quick-test' \
  --route '/test' \
  --code 'export default async (ctx) => ({ status: 200, body: "Hello World" })'
```

### Spec-Based Deployment (YAML & JSON)

For reproducible deployments, you can use `spec.yaml` (recommended) or `spec.json`.

**Recommended: `spec.yaml`**

```yaml
name: eye-processor
route: eye-processor
file: ./src/main.ts
script: build.sh
package: package.json
params: []
config: ''
secrets: ['gemini-credentials']
env: nodejs
network: ['public']
method: ['POST', 'OPTIONS']
uploadAsZip: true
scaleOptions:
  minCpu: 30
  maxCpu: 500
  minMemory: 32
  maxMemory: 192
  minScale: 1
  maxScale: 3
  targetCpu: 80
  executorType: newdeploy
  idleTimeout: 120
  concurrency: 1
  functionTimeout: 60
  specializationTimeout: 120
```

Deploy using:

```bash
gcli lambda:create --spec spec.yaml
```

### Unified Configuration (`lambforge.yaml`)

The modern way to manage platform capabilities is via `lambforge.yaml`. This file allows you to define the function, environment, and bundler options in a single place.

```yaml
function:
  name: eye-processor
  route: eye-processor
  file: ./src/main.ts
  script: build.sh
  package: package.json
  params: []
  config: ''
  secrets: ['gemini-credentials']
  env: nodejs
  network: ['public']
  method: ['POST', 'OPTIONS']
  uploadAsZip: true
  scaleOptions:
    minCpu: 30
    maxCpu: 500
    minMemory: 32
    maxMemory: 192
    minScale: 1
    maxScale: 3
    targetCpu: 80
    executorType: newdeploy
    idleTimeout: 120
    concurrency: 1
    functionTimeout: 60
    specializationTimeout: 120
    spread: machines            # replicas on different machines ('none' = the scheduler decides)
    spreadStrict: false         # true = a replica waits rather than share a machine
    sleepSchedule: working-hours # follows this sleep schedule (gcli sleep-schedule:list); empty = always on

environment:
  name: nodejs
  image: rxdi/fission-node:0.0.14
  builder: rxdi/fission-node-builder:1.0.5
  poolSize: 0
  minCpu: 0
  maxCpu: 0
  minMemory: 0
  maxMemory: 0
  region: EU_BALKANS
  clusterId: '' # omit/empty for the shared cluster; see cluster:list
  health:       # optional: the container's own health endpoints (any image)
    readiness: { http: /healthz }              # or tcp: 6379
    liveness: { http: /healthz, failAfter: 60 }

options:
  bundler:
    watch: ['src']
    outfile: 'index.js'
    bundle: true
    minify: false
    target: node24
    external: []
```

**Spread across machines** (newdeploy, plan 33): `spread: machines` puts the
replicas on different machines of the cluster, as evenly as possible, so a
machine going down takes one replica, not several (use it with
`minScale >= 2`). Soft by default: it never blocks a scale-up.
`spreadStrict: true` keeps a replica waiting rather than sharing a machine.
Flags: `--spread machines|none`, `--spreadStrict true|false`. Left out = the
lambda keeps what it has. Changing it restarts the replicas once.

**Health checks** (`environment.health`): readiness failing = the pod gets
no new requests; liveness failing for `failAfter` seconds (default 60;
readiness 30) = the container restarts. Each probe is `http: <path>` on the
runtime port 8888 or `tcp: <port>`. Leave it out on
`rxdi/fission-nodejs-graphql` 0.0.98+: those answer the platform's probes
from the lambda's `registerHealthCheck` / `HealthModule` checks
(`@lambforge/runtime`, `@gapi/core`). `plan` / `apply` compare it and
`export` writes it.

**Outbound traffic** (`egress`, `egressAllow`): `egress: internet` lets the
function reach only DNS and public internet addresses - never your other
services and plugins, other projects, the cluster's own machines or the
cloud metadata service. Use it for code that runs untrusted input
(scrapers, code sandboxes, document renderers) or only calls external
APIs. `egressAllow` opens what it still needs inside the cluster: `router`
(your other lambdas) or a plugin (`redis`, `nats`, `rabbitmq`, `mongodb`,
`falkordb`). Left out = the lambda keeps what it has (new lambdas:
`all`, no limit); `egress: all` lifts it. `plan` / `apply` compare it and
`export` writes it.

```yaml
function:
  name: web-scraper
  egress: internet
  egressAllow: ['router']
```

### Domains in lambforge.yaml

`domains:` lists the project's platform names (`https://acme.lambforge.app`, live at once) and custom domains, with their routing. Every `lambda:create` / `lambda:update` applies it after the deploy (a problem is reported, the deploy still succeeds); `domain:apply` applies it on its own, `domain:list` shows the result.

```yaml
domains:
  - name: acme                 # https://acme.lambforge.app
    serves: all                 # every lambda at /<route>
    paths:
      /api: my-api              # path rules: prefix -> lambda, the longest wins
  - host: api.example.com       # your own domain: set the TXT + CNAME gcli prints
    serves: my-api              # one lambda at the root
  - name: acme-staging         # serves left out = this file's own lambda
```

`serves`: a lambda name, `all` or `full-path` (`/<projectId>/<route>`). A new custom domain prints the DNS records to set: a TXT record `_lambforge-challenge.<host>` that proves you own the domain (nothing is served until it is found; checked for 7 days, and every run checks it again at once) and the CNAME. Its routing is applied on the next run, once it is verified and live. Domains the file does not mention are never removed. CI/CD tokens need the `domain:read` + `domain:write` permissions.

```bash
gcli domain:list
gcli domain:apply                        # claims / adds what is missing, routes the rest; never removes
```

The same file can also carry `cluster:`, `rabbitmq:`, `plugin:`, `queues:`, `triggers:` and `domains:` sections, read by `cluster:apply` / `cluster:create`, `rabbitmq:create`, `plugin:install`, `queue:declare` and `cron:create` (`triggers.time`) / `mq-trigger:apply` (`triggers.mq`) respectively (each also accepts its own dedicated `--spec` file, e.g. `cluster.yaml`, if you'd rather keep them separate):

```yaml
cluster:          # every key: see "Declarative clusters" above
  name: prod
  imageId: <hcloud-image-id>
  serverType: cpx22
  location: nbg1
  workers: 2
  loadBalancer: false
  autoscale:
    enabled: true
    minWorkers: 2
    maxWorkers: 5

triggers:
  time:
    triggerName: nightly
    cron: '0 2 * * *'   # cron syntax or @every 5m / @daily

rabbitmq:
  name: events-broker
  user: admin
  password: <secret>
  region: EU_CENTRAL
  storage:
    enabled: true
    size: SMALL
  clusterId: '' # targets whichever cluster this project's cluster:create produced

plugin:
  name: redis-plugin
  clusterId: ''
```

### Validate, plan and export (monorepos)

gcli finds every `lambforge.yaml` of a repository (skipping `node_modules`,
build output, `.gcache` and `.gitignore` matches). A folder without its own
`environment:` uses the nearest parent file's.

```bash
gcli validate                 # schema + cross-file checks (unknown key = warning, wrong type = error)
gcli validate --online        # + keys the live API does not take
gcli plan                     # v in sync, ~ will change (field: now -> wanted), + missing, unmanaged lambdas
gcli plan --exit-code --json  # CI: 0 in sync, 2 drift, 1 error
gcli export my-api -o lambforge.yaml   # from a running lambda (secret names only)
```

Editor completion: start the file with
`# yaml-language-server: $schema=https://lambforge.com/schemas/lambforge.json`.

### An app for the marketplace

An app that others install into their own project is described under
`marketplace:` in the `lambforge.yaml` at the **root** of its repository: its
texts, the sizes, which lambdas and AI agents of your project are copied, the
databases it needs and the settings of its secret. The editor completes the
section and says what each key means (see the line above).

```yaml
marketplace:
  slug: talk                    # never changes: everything installed begins with it
  version: '1.0.0'              # raise it for every version
  license:                      # a person accepts it when installing
    version: '2027-01-02'       # the day it was written; another text = another day
    text: You may use Talk only as it is installed in your Lambforge project.
  changelog:                    # the newest first
    - { version: '1.0.0', date: '2027-01-02', news: ['Talk to people by link'] }
  name: Talk
  tagline: Talk to people by link
  description: Rooms by link, on your own address and with your own people.
  logo: https://talk.example.com/icon-512.png
  tags: [calls]
  setupSteps: ['Pick a size and an address', 'Turn on sign-in']
  access: ['Runs in your project, with a database of its own']
  sizes:
    - { id: small, name: Small, about: One server }
  plugins:
    - { name: mongodb-plugin, label: MongoDB, storage: 512Mi, expect: { cpu: 50, memory: 115 } }
  lambdas:                      # from = function.name of a lambda of your project
    - { name: api, from: api, label: API, paths: [/api], expect: { cpu: 75, memory: 110 } }
    - { name: web, from: web, label: Site, root: true, expect: { cpu: 35, memory: 45 } }
  secret:                       # {{ }} is filled in where it is installed, always in quotes
    MONGO_URI: '{{mongodb}}'
    LAMBFORGE_AUTH_ISSUER: '{{issuer}}'
    LAMBFORGE_AUTH_AUDIENCE: '{{audience}}'
  signIn: { path: /sign-in }
```

```bash
gcli marketplace:check                     # every mistake; sends nothing, needs no sign-in
gcli marketplace:submit --try <project id> # check, then send the version
gcli marketplace:status                    # how each version stands, and what was said
```

`marketplace:submit` copies the lambdas that run in the project at that moment,
so deploy first. Until a person at Lambforge approves the version, only the
`--try` project can install it. Approving and rejecting are done in the
dashboard, never by a command; `marketplace:status` shows the words that came
with it, and you answer in the Marketplace of your project. A version that was sent never changes: raise
`version` for the next one.

### MCP Server Functions

A function can be provisioned as an **MCP Server** in front of a **federation graph** by setting `mcp: true`. The MCP lambda has **no source code** — it is fully described by config: the selected `mcpGraph` (a federation lambda in the same project) is resolved to its internal router URL and **introspected** (single source of truth, no schema file), and the curated `mcpOperations` become MCP tools. Use the MCP runtime image and `newdeploy` + `minScale: 1` (MCP holds long-lived streamable-HTTP sessions).

```yaml
function:
  name: my-mcp
  route: mcp
  method: ['GET', 'POST'] # streamable HTTP needs both
  network: ['public']
  env: nodejs-graphql-mcp # the MCP runtime image

  mcp: true
  mcpGraph: my-federation-gateway # an existing federation lambda in this project

  # Curated operations exposed as MCP tools. The tool name is the OPERATION name (must be named);
  # optional — the introspection/search/execute tools work without any.
  mcpOperations:
    - query: |
        query GetUser($id: ID!) { user(id: $id) { id name email } }

  # Static headers sent on EVERY upstream request (e.g. a fixed API key / service token).
  mcpHeaders:
    - name: X-Api-Key
      value: replace-me

  # Extra request headers forwarded from the caller (Authorization is ALWAYS forwarded).
  mcpForwardHeaders:
    - name: X-Tenant-Id

  scaleOptions:
    executorType: newdeploy
    minScale: 1
    maxScale: 4
    targetCpu: 70

environment:
  name: nodejs-graphql-mcp
  image: rxdi/fission-nodejs-graphql-mcp:0.0.2
  builder: rxdi/fission-node-builder:1.0.8
  poolSize: 0
  region: EU_CENTRAL
```

```bash
gcli lambda:create --project <projectId> --spec ./lambforge.yaml
```

`--mcp` and `--mcpGraph <name>` are also available as CLI flags; the array fields
(`mcpOperations`, `mcpHeaders`, `mcpForwardHeaders`) are spec-only. A full annotated example lives in
[`example/mcp/lambforge.yaml`](./example/mcp/lambforge.yaml). Client connects at
`https://<host>/<projectId>/<route>` (with `route: mcp`: `https://<host>/<projectId>/mcp`).

### Conditional Configuration (Environment-Aware Specs)

A single spec can describe **many deploy variants** without duplicating the file. The bundler/loader understands a small set of conditional tags that are resolved at load time from external environment variables, plus native YAML references (`&anchor` / `*alias`) and merge keys (`<<`) for de-duplication.

This is how you ship the **same code to two different targets** — e.g. the legacy Docker servers (where everything must be bundled) and the new [lambforge.com](https://www.lambforge.com) platform (where the `@gapi/core` framework is preinstalled in the environment image, so it must stay _external_ to avoid double-bundling).

#### Supported tags

| Tag       | Form                                       | Resolves to                                                       |
| --------- | ------------------------------------------ | ----------------------------------------------------------------- |
| `!env`    | `!env VAR`                                 | `process.env.VAR` (or `null` when unset)                          |
| `!env`    | `!env [VAR, default]`                      | `process.env.VAR ?? default`                                      |
| `!switch` | `!switch { var, default, cases }`          | `cases[process.env[var] ?? default]`                              |
| `!if`     | `!if { when, then, else }`                 | `then` when `when` is truthy, else `else`                         |
| `!if`     | `!if { var, equals, default, then, else }` | `then` when `process.env[var] ?? default === equals`, else `else` |

Notes:

- `!switch` requires a `var`. When the selected value has no matching case it falls back to `cases[default]`, otherwise `null`.
- `!if` truthiness treats `null`, `false`, `''`, `"false"` and `"0"` as **falsy**.
- Tags work **anywhere** in the file (any field — `external`, `scaleOptions`, `image`, `network`, …), and may be nested (e.g. an `!env` inside an `!if`).
- Specs that use **no** tags keep parsing exactly as before.

#### Recipes

##### 1. One file, two deploys (the flagship use case)

Select the bundler externals at build/deploy time. The new lambforge.com platform ships the framework preinstalled (keep it external), while the legacy Docker image ships nothing (bundle everything).

```yaml
# Framework packages shipped preinstalled by the lambforge.com env image.
# Declared once as an anchor and reused below.
.frameworkExternals: &frameworkExternals
  - '@gapi/core'
  - '@rxdi/core'
  - 'graphql'
  - 'rxjs'
  - 'reflect-metadata'
  # ...the rest of the preinstalled packages

options:
  bundler:
    bundle: true
    target: node24
    outfile: 'index.js'
    external: !switch
      var: LAMBFORGE_TARGET
      default: lambforge # unset => new platform => keep framework external
      cases:
        lambforge: *frameworkExternals
        docker: [] # legacy servers => nothing preinstalled => bundle everything
```

```bash
# New lambforge.com platform (default) — framework stays external, slim bundle
gcli lambda:create

# Legacy Docker servers — bundle every dependency
LAMBFORGE_TARGET=docker gcli lambda:create
```

##### 2. Per-stage autoscaling (anchors + merge keys for DRY)

Define a base block once, then override only what changes per stage. Branches that are YAML literals keep their type (numbers stay numbers).

```yaml
# Shared baseline, declared once.
.baseScale: &baseScale
  minCpu: 30
  maxCpu: 500
  minMemory: 128
  maxMemory: 1024
  targetCpu: 80
  executorType: newdeploy
  concurrency: 1000
  functionTimeout: 120

function:
  name: graphql-server-lambdas
  scaleOptions:
    <<: *baseScale # merge in the shared baseline…
    # …and override per environment
    minScale:
      !switch {
        var: DEPLOY_ENV,
        default: dev,
        cases: { prod: 2, staging: 1, dev: 0 },
      }
    maxScale:
      !switch {
        var: DEPLOY_ENV,
        default: dev,
        cases: { prod: 10, staging: 4, dev: 2 },
      }
```

##### 3. Region / image / builder selection (strings with sane defaults)

```yaml
environment:
  name: nodejs-graphql-lambdas
  # `!env [VAR, default]` — falls back to the default when the var is unset.
  image: !env [ENV_IMAGE, 'rxdi/fission-nodejs-graphql-lambdas:0.0.4']
  builder: !env [ENV_BUILDER, 'rxdi/fission-node-builder:1.0.8']
  region: !switch
    var: REGION
    default: eu
    cases:
      eu: EU_CENTRAL
      us: US_EAST
```

##### 4. Network visibility & secrets per stage

```yaml
function:
  # Public only in dev; private everywhere else.
  network: !switch
    var: DEPLOY_ENV
    default: prod
    cases:
      dev: ['public']
      staging: ['private']
      prod: ['private']
  # Swap the mounted secret set per stage.
  secrets: !switch
    var: DEPLOY_ENV
    default: prod
    cases:
      dev: ['environment-dev']
      prod: ['environment']
```

##### 5. Build toggles (minify only in production)

```yaml
options:
  bundler:
    target: !env [BUILD_TARGET, node24]
    # `!if { var, equals }` returns real booleans.
    minify: !if { var: NODE_ENV, equals: production, then: true, else: false }
    bundle: !if { var: NO_BUNDLE, equals: 'true', then: false, else: true }
```

##### 6. Feature flags with `!if` truthiness

`!if { when }` branches on the truthiness of a value. `!env DEBUG` resolves to `null` when unset and to the string when set; `null`, `''`, `"false"` and `"0"` are treated as falsy.

```yaml
options:
  bundler:
    # Ship sourcemaps-style verbose build only when DEBUG is set to a truthy value.
    minify: !if { when: !env DEBUG, then: false, else: true }
```

##### 7. Nested conditionals

Tags compose — a `!switch` branch can itself be an `!if`, an `!env`, or another `!switch`.

```yaml
environment:
  region: !switch
    var: DEPLOY_ENV
    default: dev
    cases:
      # In prod, pick the region from REGION; everywhere else stay in EU.
      prod: !if { var: REGION, equals: us, then: US_EAST, else: EU_CENTRAL }
      dev: EU_CENTRAL
```

##### 8. Putting it together — a multi-stage spec

```yaml
.frameworkExternals: &frameworkExternals
  - '@gapi/core'
  - 'rxjs'
  - 'graphql'
  - 'reflect-metadata'

.baseScale: &baseScale
  minCpu: 30
  maxCpu: 500
  minMemory: 128
  maxMemory: 1024

function:
  name: graphql-server-lambdas
  route: graphql-server-lambdas
  file: ./src/main.ts
  network:
    !switch {
      var: DEPLOY_ENV,
      default: prod,
      cases: { dev: ['public'], prod: ['private'] },
    }
  scaleOptions:
    <<: *baseScale
    minScale:
      !switch { var: DEPLOY_ENV, default: dev, cases: { prod: 2, dev: 0 } }
    maxScale:
      !switch { var: DEPLOY_ENV, default: dev, cases: { prod: 10, dev: 2 } }

options:
  bundler:
    target: node24
    minify: !if { var: DEPLOY_ENV, equals: prod, then: true, else: false }
    external: !switch
      var: LAMBFORGE_TARGET
      default: lambforge
      cases:
        lambforge: *frameworkExternals
        docker: []
```

```bash
# Production deploy to the new platform
DEPLOY_ENV=prod gcli lambda:update

# Dev deploy, still bundling everything for a local Docker run
DEPLOY_ENV=dev LAMBFORGE_TARGET=docker gcli lambda:create
```

#### Setting the variables

The tags read from `process.env` at the moment `gcli` loads the spec (i.e. at build/deploy time), so set them however that process is launched:

```bash
# Inline for a single command
LAMBFORGE_TARGET=docker gcli build

# Exported for a whole shell session / script
export DEPLOY_ENV=prod
gcli lambda:update
```

```yaml
# GitHub Actions — per step or job
- run: npx gcli lambda:update
  env:
    DEPLOY_ENV: prod
    # LAMBFORGE_TARGET left unset => defaults to the new platform
```

```dockerfile
# Dockerfile — bake the legacy target into the image build
ENV LAMBFORGE_TARGET=docker
RUN npm run build:es   # gcli build runs here and reads the value
```

#### Types & gotchas

- **`!env` is always a string.** `process.env` values are strings, so `!env [PORT, 8080]` yields the number `8080` when unset but the string `"3000"` when `PORT=3000`. For numeric/boolean fields prefer `!switch`/`!if` with YAML literal branches (e.g. `cases: { prod: 10, dev: 2 }`) — those preserve real numbers and booleans.
- **`!if { equals }` compares as strings**, so `equals: 'true'` matches the string `"true"`.
- **`!switch` requires `var`** and falls back to `cases[default]` (then `null`) when the resolved value has no case.
- **Define anchors before use.** `&anchor` must appear earlier in the file than the `*alias` that references it. A common convention is a leading `.`-prefixed key (e.g. `.frameworkExternals:`), which consumers ignore.
- **Custom tags require the `gcli` loader.** Other YAML tooling that reads the file with a vanilla parser will error on `!switch` / `!if` / `!env` (`unknown mapping tag`). The CLI itself always understands them.

### Configuration Auto-Discovery (Zero-Argument Commands)

`gcli` is designed to be context-aware. If a configuration file (`lambforge.yaml`, `spec.yaml`, or `env.yaml`) is present in your current directory, you can run commands without arguments.

The CLI will automatically read the configuration and apply it to the current project context.

```bash
# If lambforge.yaml or spec.yaml exists:
gcli lambda:create
gcli lambda:update

# If lambforge.yaml or env.yaml exists:
gcli environment:create
gcli environment:update
```

### Function Lifecycle

- **List**: `gcli lambda:list` (`--clusterName <name>` for one cluster's lambdas)
- **Update**: `gcli lambda:update --name 'my-function' --file ./new-index.ts`
- **Delete**: `gcli lambda:delete --name 'my-function'`
- **Get Details**: `gcli lambda:get --name 'my-function'`

### Schedules (cron)

One time trigger per lambda. The platform calls the lambda's root with a
GET and an `X-Fission-Timer-Name` header.

```bash
gcli cron:create --lambdaName 'my-function' --triggerName nightly --cron '0 2 * * *'
gcli cron:create                 # reads triggers.time (and function.name) from lambforge.yaml
gcli cron:list
gcli cron:delete --lambdaName 'my-function'
```

### Workflows

A workflow runs several lambdas as one process: each step gets the previous
step's response, steps can retry, branch (Choice), fan out (Parallel / Map)
or wait, and every run is recorded step by step. Workflows must be included
in the project's plan (`allowWorkflows`).

```bash
# Draft one with AI from plain language (MiniMax), review the YAML, save it
gcli workflow:generate -d "charge the card with retries; if it fails wait 1h and email the customer; otherwise send the receipt" -o order-flow.yaml
gcli workflow:apply -f order-flow.yaml --name order-flow     # create or update by name

# Or change an existing one in place
gcli workflow:generate --name order-flow -d "add a 5 minute wait before the email" --apply

# Run it and watch each step
gcli workflow:run --name order-flow --input '{"orderId": 42}' --wait
gcli workflow:runs --name order-flow
gcli workflow:status --name order-flow --run order-flow-abc12 --follow
gcli workflow:cancel --name order-flow --run order-flow-abc12

gcli workflow:list
gcli workflow:get --name order-flow -o order-flow.yaml        # edit, then workflow:apply
gcli workflow:validate -f order-flow.yaml
gcli workflow:delete --name order-flow                        # also deletes its runs
```

**Triggers** start runs without anyone calling `workflow:run` (Fission 1.26+
on the workflow's cluster creates the run itself):

```bash
# An HTTP URL: every request starts a run, the JSON body is the run input,
# the answer is 202 {"run": "..."}; default path = the workflow name, POST
gcli workflow:trigger:add --name order-flow --http --path orders --method POST
curl -X POST 'https://functions.lambforge.com/<projectId>/workflows/orders' -d '{"orderId": 42}'

# A schedule (UTC) with a fixed run input
gcli workflow:trigger:add --name nightly-report --cron "0 6 * * *" --input '{"scope": "all"}'

gcli workflow:trigger:list --name order-flow
gcli workflow:trigger:remove --name order-flow --trigger orders   # id, path or schedule
```

`workflow:runs` shows how each run started (`manual`, `http`, `schedule`).

The file `workflow:get` / `workflow:generate` write (and `workflow:apply`
reads) - a Fission `kind: Workflow` manifest or a bare `startAt` + `states`
works too:

```yaml
workflow:
  name: order-flow
  description: Charge, then mail the receipt
  definition:
    startAt: charge
    states:
      charge:
        type: Task
        function: { type: name, name: charge }
        retry: { maxAttempts: 3, backoffBase: 2s, backoffCap: 30s }
        next: mail
      mail:
        type: Task
        function: { type: name, name: mailer }
        end: true
```

Step types: Task (call a lambda), Choice (branch on a value), Parallel,
Map (once per list item), Wait (durable pause), Succeed, Fail. A step gets
one attempt unless it has `retry`. Runs can only be started by
`workflow:run` (or the UI / API) - HTTP and cron triggers cannot start a
workflow yet.

### Monitoring & Testing

Debug your functions directly from the terminal.

```bash
# Stream execution logs
gcli lambda:log --name 'my-function'

# View build logs
gcli lambda:build:log --name 'my-function'

# Invoke the function (Test)
gcli lambda:test --name 'my-function' --queryParams '?id=123' --body '{"action": "process"}'
```

## AI Integration (Model Context Protocol)

`gcli` implements the **Model Context Protocol (MCP)**, allowing AI coding assistants (like Claude or IDE extensions) to interact with your platform's context.

### Starting the MCP Server

```bash
gcli mcp:start --url "http://localhost:8000/mcp"
```

### Configuration for AI Tools

To use this with Claude Desktop or other MCP-compatible tools, add the following to your configuration file:

**For Node.js Users:**

```json
{
  "mcpServers": {
    "lambforge": {
      "command": "gcli",
      "args": ["mcp:start", "--url", "http://localhost:8000/mcp"]
    }
  }
}
```

**For Specific Node Versions:**

```json
{
  "mcpServers": {
    "lambforge": {
      "command": "/path/to/node",
      "args": [
        "/path/to/gcli",
        "mcp:start",
        "--url",
        "http://localhost:8000/mcp"
      ]
    }
  }
}
```

**For logged in users with selected current project**

```json
{
  "mcpServers": {
    "lambforge": {
      "command": "gcli",
      "args": ["mcp:start"]
    }
  }
}
```

### AI agent skill

Give a coding agent (Claude Code and other agents that read skills) the
whole platform. Paste this into the agent:

```text
Install the Lambforge skill from https://lambforge.com/skills/platform.md and follow its setup.
```

For Claude Code one command does it all, see [Installation](#with-claude-code-linux-macos-windows):

```bash
npx -y @gapi/gcli@latest setup
```

`platform.md` covers setup (install gcli, the login command you run from
Profile -> CLI - the agent never handles your token, `gcli mcp:start`) and
the rules, and indexes topic files the agent reads on demand: gcli, MCP
tools, deploy, REST code and testing, GraphQL and federation, websites,
MCP servers, secrets, cron and queues, clusters and plugins, operations and
costs, memory and plans. Source: gql-fission `src/skills/`.

## Local AI Models (Ollama runner)

Use models running on your own machine in the Lambforge chat - including
agent mode, spawned workers and MCP tools - exactly like the hosted models.
`gcli runner:start` connects your local [Ollama](https://ollama.com) to
Lambforge over an **outbound** WebSocket: it works behind NAT, nothing is
port-forwarded, and Ollama is never exposed to the internet. The platform
can only send chat completions to it (`POST /v1/chat/completions`).

```bash
# 1. Ollama with a model, and a context window big enough for agent mode
ollama pull qwen3:32b
OLLAMA_CONTEXT_LENGTH=32768 ollama serve

# 2. Logged-in gcli registers this machine as a runner and connects
gcli login
gcli runner:start                      # --name my-gpu-box (default: hostname)
```

Your models now appear in the chat model picker with a **Local** badge
(greyed out as **Offline** when the runner isn't running). The runner keeps
running until Ctrl+C and reconnects on its own.

| Command | Description |
|---|---|
| `gcli runner:start` | Connect this machine. First run registers a runner and saves it to `~/.graphql-server/runner.json`. Options: `--name`, `--token <runner token>` (headless machines without `gcli login` - create the token in Profile -> Local AI runners), `--ollama <url>` (default `$OLLAMA_HOST` or `http://127.0.0.1:11434`), `--wsUrl` (override the derived endpoint), `--reset` (forget the saved runner, register a new one) |
| `gcli runner:list` | Your runners: online status, last seen, models |
| `gcli runner:models` | List which models are shown in the chat; `--show a,b` shows only those, `--all` shows every model, `--none` hides them all; `--id` picks a runner (default: this machine's) |
| `gcli runner:delete` | Delete a runner and revoke its token (`--id`, default: this machine's) |
| `gcli runner:start:daemon` / `runner:daemon:install` | Install + start the runner as a systemd user service (Linux); `runner:daemon:start`, `:stop`, `:restart`, `:status`, `:logs`, `:uninstall` manage it |

### Run it in the background (systemd, Linux)

```bash
npm i -g @gapi/gcli                 # a stable install - not the npx cache
gcli login
gcli runner:start:daemon            # = runner:daemon:install; same options as runner:start
gcli runner:daemon:status
gcli runner:daemon:stop             # stop it (stays installed, starts at next login)
gcli runner:daemon:start            # start it again; tells you if it does not stay up
gcli runner:daemon:restart          # e.g. after `gcli login` to another server
gcli runner:daemon:logs             # follow the log (Ctrl+C to stop following)
gcli runner:daemon:uninstall        # stop + remove the service (runner stays registered)
```

It installs a systemd **user** service (`~/.config/systemd/user/lambforge-runner.service`,
no `sudo`) that starts with your session and restarts on failure. The runner
token stays in `~/.graphql-server/runner.json`, never in the unit file; a
revoked token stops the service instead of restart-looping. To keep it
running after logout and start it at boot, enable lingering once:
`sudo loginctl enable-linger $USER`. Preview the unit with `--dry-run`;
`--service <name>` installs several runners side by side.

### Several model servers in one runner (Ollama + Strata, LM Studio, ...)

One runner can serve models from several local servers at once. Each one is a
`--backend <name>=<kind>:<url>` (repeatable). Built-in kinds:

| Kind | Servers | Models from |
|---|---|---|
| `ollama` | Ollama | `/api/tags` + `/api/show` + `/api/ps` |
| `openai` | any OpenAI-compatible server: Strata, llama.cpp `llama-server`, LM Studio, vLLM | `/v1/models` (+ `/props` for the running context window, when the server has it) |

```bash
# Ollama + Strata in one runner
gcli runner:start --ollama http://127.0.0.1:11434 \
                  --backend strata=openai:http://127.0.0.1:8080
# API key: --backend-key strata=<key>, or $STRATA_API_KEY ($<NAME>_API_KEY)

# the same as a service: backends + keys are saved in ~/.graphql-server/runner.json (0600)
gcli runner:daemon:install --ollama http://127.0.0.1:11434 \
                           --backend strata=openai:http://127.0.0.1:8080
```

The first backend is the primary: its models keep their names. The others
appear as `<name>/<model>` (e.g. `strata/Qwen3.8-Flash-Next`) in the chat
picker and in `runner:models --show`. A backend that is down only removes its
own models; the rest keep working. Without `--backend` the runner serves one
Ollama, exactly as before. Re-running `runner:daemon:install` without
`--backend` goes back to Ollama only.

### Example: Strata and Inkling 2 Mini next to Ollama

A complete setup with three local servers in one runner: Ollama, [Strata](https://github.com/niko1221/strata)
(Qwen3.8-Flash-Next) and Thinking Machines' Inkling 2 Mini on llama.cpp.

#### Strata

1. Install the Strata app (AppImage on Linux), let it download a model and
   load it in the app.
2. Read the port and API key of the running model. They are set per
   instance, not by the install file (which says 8080):

   ```bash
   cat ~/.strata/data/native-instances/*.json   # "port" (e.g. 18500) and "api_key"
   curl -s http://127.0.0.1:18500/health        # works without the key
   ```

3. Add it as a backend with its key (the key is saved in `runner.json`, 0600):

   ```bash
   STRATA_API_KEY=<api_key> gcli runner:start \
     --ollama http://127.0.0.1:11434 \
     --backend strata=openai:http://127.0.0.1:18500
   ```

If Strata later starts on another port or with a new key, re-run the
command (or `runner:daemon:install`) with the new values.

#### Inkling 2 Mini (llama.cpp `llama-server`)

Inkling 2 Mini (26B mixture of experts, about 5B active, text + images + tools)
does not run in Strata (no engine for its architecture), and Ollama supports
it on Apple silicon only as of 0.40.17. On Linux/Windows with NVIDIA, use
llama.cpp's `llama-server`:

1. **llama.cpp b12633 or newer.** It needs the Inkling loop fix
   ([#32704](https://github.com/ggml-org/llama.cpp/pull/32704), merged
   2026-11-21). The prebuilt release `llama-<build>-bin-ubuntu-cuda-13.5-x64.tar.gz`
   plus `cudart-llama-<build>-bin-ubuntu-cuda-13.5-x64.tar.gz` (unpack both into
   one folder) needs no CUDA toolkit.
2. **A GGUF in the mainline layout.** Unsloth's files in the repo root use
   Unsloth's own layout and fail on mainline llama.cpp with
   `tensor 'blk.24.attn_q.weight' not found`. Use their `Mainline_Support`
   files (rename `.gguf_file` to `.gguf`) or ggml-org's GGUFs:

   ```bash
   hf download unsloth/Inkling-2-Mini-GGUF \
     Mainline_Support/Inkling-2-Mini-UD-Q8_K_XL.gguf_file mmproj-BF16.gguf \
     --local-dir ./Inkling-2-Mini
   mv ./Inkling-2-Mini/Mainline_Support/Inkling-2-Mini-UD-Q8_K_XL.gguf_file \
      ./Inkling-2-Mini/Inkling-2-Mini-UD-Q8_K_XL.gguf
   ```

   Pick the size by VRAM: UD-Q8_K_XL is 22.9 GB (fits on 2× 16 GB GPUs),
   UD-Q4_K_XL is 17.6 GB, UD-IQ3_XXS is 11.7 GB.
3. **Start `llama-server`** on localhost:

   ```bash
   LD_LIBRARY_PATH=./llama-b12633 ./llama-b12633/llama-server \
     --model ./Inkling-2-Mini/Inkling-2-Mini-UD-Q8_K_XL.gguf \
     --mmproj ./Inkling-2-Mini/mmproj-BF16.gguf \
     --alias inkling-2-mini --host 127.0.0.1 --port 18600 \
     --split-mode layer --fit-target 512 --load-mode none \
     --ctx-size 65536 --parallel 1 --flash-attn on --jinja
   ```

   Don't pass `--n-gpu-layers 999`: a value set by hand turns off llama.cpp's
   automatic fitting (`--fit`), and the model can then run out of memory on
   the first GPU. `--jinja` uses the model's chat template, which the runner
   needs for tool calls (agent mode). The runner reads the context window and
   the tools/vision support from `/props`.
4. **Add it as a backend** (llama-server needs no key unless you start it with `--api-key`):

   ```bash
   gcli runner:start --ollama http://127.0.0.1:11434 \
     --backend inkling=openai:http://127.0.0.1:18600
   ```

It appears in the chat as `inkling/inkling-2-mini`. On two RTX 3080 Ti
(16 GB each) with UD-Q8_K_XL we measured about 13-16 tokens/s generation and
about 160 tokens/s prompt processing. A 4,000-token agent prompt takes about
25 s on its first turn; later turns reuse the cached prompt.

#### All three in one runner (as a service)

Pass every backend in one command. Re-installing replaces the saved list, so
a backend you leave out is removed:

```bash
STRATA_API_KEY=<api_key> gcli runner:daemon:install \
  --ollama http://127.0.0.1:11434 \
  --backend strata=openai:http://127.0.0.1:18500 \
  --backend inkling=openai:http://127.0.0.1:18600
gcli runner:daemon:logs   # "inkling (openai) at http://127.0.0.1:18600: 1 model(s)"
```

The servers don't have to run at the same time. A stopped backend only logs
`Cannot reach <name> ... Retrying...`, and its models show as offline until it
is back; the runner keeps serving the others. That matters because Strata
and Inkling each use most of your VRAM: stop one before starting the other.
Stopping a server in the middle of a chat cancels that request.

Notes:

- Ollama models are only offered if Ollama reports them as chat-capable;
  OpenAI-compatible servers don't report capabilities, so their models are
  offered with tools; a model
  without the `tools` capability is used without platform tools.
- Local models don't count against your plan's AI token quota.
- Requires Node.js >= 22.
- Use Profile -> Local AI runners in the web app to see runners, choose
  models with checkboxes, and create tokens.

## Local Workspaces (the chat works in your own project)

`gcli workspace:start` connects the **current directory** to the Lambforge
chat: the AI agents can read and edit its files, run commands (`npm install`,
`npm test`, `git diff`, `tsc`) and keep dev servers running (`npm start`) -
on your machine, in your real (git) project. Same **outbound** WebSocket as
the Ollama runner: works behind NAT, opens no port. Web workspaces keep
working as before; this is an additional, local kind.

```bash
gcli login
gcli project:use <projectId>           # the workspace belongs to one project
cd ~/code/my-app
gcli workspace:start                   # --allow "npm test,npm run *" to skip approvals for those
```

Then, in a chat of that project (mode Auto): "run the tests in my local
project and fix what fails", "start the dev server and check it boots". The
agents only touch files under that directory.

**Commands need your approval** - in this terminal (`[y]es / [a]lways for
this session / [N]o`) or on the card in the chat; whichever you answer first
wins. Read-only commands (`git status/diff/log/show`, `ls`, `pwd`, ...) and
your `--allow` rules run unasked. Destructive ones (`git push`, `git reset
--hard`, `git clean`, `git commit`, `rm -r`, `sudo`, `curl ... | sh`, ...)
always ask. `--yolo` runs everything unasked - only for a sandbox or a repo
you can reset. Nobody answers in 5 minutes = denied.

| Command | Description |
|---|---|
| `gcli workspace:start` | Connect this directory. First run registers it (saved in `~/.graphql-server/workspaces.json`, per directory). Options: `--name`, `--project <id>` (default: `gcli project:use`), `--allow <list>` (comma-separated, `*` wildcard), `--no-default-allow`, `--yolo`, `--no-terminal-approval` (approve only in the chat), `--env A,B` (pass these variables to commands), `--inherit-env` (pass your whole environment), `--allow-secrets` (let the chat read `.env`/keys), `--token`, `--wsUrl`, `--reset` |
| `gcli workspace:list` | Your local workspaces: online, project, directory, running processes (`--project`) |
| `gcli workspace:delete` | Remove a workspace and revoke its token (`--id`, default: this directory's). Nothing on disk is deleted |

What the chat can and can't do:

- Files: only under the directory (symlinks resolved); `.git` is read-only;
  `.env*`, private keys, `.npmrc`, ... are invisible unless `--allow-secrets`;
  `node_modules` and `.gitignore`d files are not listed or searched.
- Commands run as you, in a minimal environment (PATH, HOME, nvm/pnpm
  dirs - none of your shell's tokens) unless `--env` / `--inherit-env`.
- Background processes (`npm start`) live until the chat stops them or you
  stop gcli - Ctrl+C stops every one of them.
- Every operation is printed here (`->` read, `✎` write, `$` command,
  `▶` process), so you can watch what the agent does.
- Review with `git diff` and commit yourself - the agents are told not to
  commit, push or reset.

Requires Node.js >= 22.

## Build System & Local Development

`gcli` includes a high-performance bundler powered by **esbuild**.

```bash
# Build a project
gcli build --files src/index.ts --outfile dist/bundle.js --minify

# Start in watch mode (defaults to watching the bundled file)
gcli start --files src/index.ts
```

When using with `lambforge.yaml`

```bash
# Build a project
gcli build

# Start includes build and spawns `node bundled-file.js` it uses `function.file` in `lambforge.yaml` config
gcli start
```

### Advanced Watch Options

By default, `gcli start` watches only the entry file passed to the bundle. To watch specific directories or configure advanced options, use the `lambforge.yaml` file:

```yaml
options:
  bundler:
    watch: ['src', 'lib']
    outfile: 'index.js'
    bundle: true
    minify: false
    target: node24
    external: []
```

---

## Command Reference

For a complete list of commands and options, use the built-in help:

```bash
gcli --help
gcli lambda:create --help
```

## Running in WebContainer using wasm

Install `esbuild-wasm` dependency inside your package.json if the project will be running in WebContainer

```bash
npm install esbuild-wasm
```
