import { lastValueFrom, of } from 'rxjs';
import { switchMap, tap } from 'rxjs/operators';

import { parseProjectId, projectIdForChange } from '~/helpers';
import { AgentsApi } from '~/services/agents-api';
import { ui } from '~/services/ui';

import { agentRow, defined, findAgent$, withInputs } from './shared';

interface AgentFlags {
  project?: string;
  name?: string;
  type?: string;
  /** audio = it turns sound into text (graphql-server audio-agents) */
  kind?: string;
  language?: string;
  description?: string;
  instructions?: string;
  instructionsFile?: string;
  tools?: string[];
  mcp?: string;
  model?: string;
  active?: boolean;
  json?: boolean;
}

/** `--fallback-model none`, `--language none` clear it. */
const orNull = (v?: string) =>
  v === undefined ? undefined : /^(none|off|-)$/i.test(v.trim()) ? null : v;

/** What an audio agent hears with when no --model is given. */
const AUDIO_MODEL = 'audio/openai/whisper-large-v3';

const print = (json: boolean | undefined, value: unknown, line: () => void) =>
  json ? ui.print(JSON.stringify(value, null, 2)) : line();

export const list = (cmd: { project?: string; json?: boolean }) =>
  lastValueFrom(
    parseProjectId(cmd.project).pipe(
      switchMap((projectId) => AgentsApi.list(projectId)),
      tap((agents) =>
        print(cmd.json, agents, () =>
          agents.length
            ? ui.table(agents.map(agentRow))
            : ui.info('No agents yet - gcli agent:create --help'),
        ),
      ),
    ),
  );

export const create = (cmd: AgentFlags) =>
  lastValueFrom(
    projectIdForChange(cmd.project).pipe(
      switchMap((projectId) =>
        withInputs(projectId, cmd, ({ instructions, mcpLambdaId }) => {
          const audio = cmd.kind === 'audio';
          if (
            !cmd.name ||
            !cmd.type ||
            (instructions === undefined && !audio)
          ) {
            throw new Error(
              'agent:create needs --name, --type and --instructions (or --instructions-file); --kind audio needs no instructions',
            );
          }
          return AgentsApi.create(
            projectId,
            defined({
              name: cmd.name,
              type: cmd.type,
              kind: cmd.kind,
              language: orNull(cmd.language),
              instructions: instructions ?? '',
              description: cmd.description,
              tools: cmd.tools,
              modelName: cmd.model ?? (audio ? AUDIO_MODEL : undefined),
              mcpLambdaId,
              isActive: cmd.active,
            }),
          );
        }),
      ),
      tap((agent) =>
        print(cmd.json, agent, () =>
          ui.success(`Agent "${agent.name}" created (${agent.id})`, 'agent'),
        ),
      ),
    ),
  );

export const update = (
  ref: string,
  cmd: AgentFlags & {
    /** plan 67 B: used once when the primary model fails */
    fallbackModel?: string;
    /** plan 67 B: embed.liveAnswer - false = no streamed answer text */
    liveAnswer?: boolean;
    /** plan 67 B: embed.sessionModels - models a session may pick */
    sessionModel?: string[];
  },
) =>
  lastValueFrom(
    projectIdForChange(cmd.project).pipe(
      switchMap((projectId) =>
        findAgent$(projectId, ref).pipe(
          switchMap((agent) =>
            withInputs(projectId, cmd, ({ instructions, mcpLambdaId }) => {
              const payload = defined({
                name: cmd.name,
                type: cmd.type,
                kind: cmd.kind,
                language: orNull(cmd.language),
                instructions,
                description: cmd.description,
                tools: cmd.tools,
                modelName: cmd.model,
                fallbackModelName: orNull(cmd.fallbackModel),
                mcpLambdaId,
                isActive: cmd.active,
              });
              const embed = defined({
                liveAnswer: cmd.liveAnswer,
                sessionModels: cmd.sessionModel?.length
                  ? cmd.sessionModel.filter((m) => m !== 'none')
                  : undefined,
              });
              if (!Object.keys(payload).length && !Object.keys(embed).length) {
                throw new Error(
                  'Nothing to change - see gcli agent:update --help',
                );
              }
              return (
                Object.keys(payload).length
                  ? AgentsApi.update(agent.id, payload)
                  : of(agent)
              ).pipe(
                switchMap((updated) =>
                  Object.keys(embed).length
                    ? AgentsApi.embed(agent.id, embed)
                    : of(updated),
                ),
              );
            }),
          ),
        ),
      ),
      tap((agent) =>
        print(cmd.json, agent, () =>
          ui.success(`Agent "${agent.name}" updated`, 'agent'),
        ),
      ),
    ),
  );

export const remove = (ref: string, cmd: { project?: string }) =>
  lastValueFrom(
    projectIdForChange(cmd.project).pipe(
      switchMap((projectId) => findAgent$(projectId, ref)),
      switchMap((agent) =>
        AgentsApi.remove(agent.id).pipe(
          tap(() => ui.success(`Agent "${agent.name}" deleted`, 'agent')),
        ),
      ),
    ),
  );

export const publish = (
  ref: string,
  cmd: {
    project?: string;
    origin?: string[];
    identity?: string;
    welcome?: string;
    suggestion?: string[];
    showToolDetails?: boolean;
    maxMessages?: string;
    maxMessageLength?: string;
    retentionDays?: string;
    json?: boolean;
  },
  // commander calls an action as (agent, options, command): only an
  // explicit `false` (agent:unpublish) unpublishes. Taking the Command as
  // this flag sent it in the request ("Converting circular structure to
  // JSON", 2026-12-05).
  publishedFlag: unknown = true,
) => {
  const published = publishedFlag !== false;
  return lastValueFrom(
    projectIdForChange(cmd.project).pipe(
      switchMap((projectId) => findAgent$(projectId, ref)),
      switchMap((agent) =>
        AgentsApi.embed(
          agent.id,
          defined({
            published,
            allowedOrigins: cmd.origin,
            identity: cmd.identity,
            welcome: cmd.welcome,
            suggestions: cmd.suggestion,
            showToolDetails: cmd.showToolDetails,
            maxMessagesPerConversation: cmd.maxMessages
              ? Number(cmd.maxMessages)
              : undefined,
            maxMessageLength: cmd.maxMessageLength
              ? Number(cmd.maxMessageLength)
              : undefined,
            retentionDays: cmd.retentionDays
              ? Number(cmd.retentionDays)
              : undefined,
          }),
        ),
      ),
      tap((agent) =>
        print(cmd.json, agent, () => {
          ui.success(
            published
              ? `Agent "${agent.name}" published (${agent.embed?.identity ?? 'auto'})`
              : `Agent "${agent.name}" unpublished - visitors can no longer use it`,
            'agent',
          );
          if (published && !(agent.embed?.allowedOrigins ?? []).length) {
            ui.warn(
              'No allowed sites yet: browsers are refused until you add --origin https://your.site',
              'agent',
            );
          }
        }),
      ),
    ),
  );
};
