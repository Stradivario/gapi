import { lastValueFrom, of } from 'rxjs';
import { catchError, map, switchMap, tap } from 'rxjs/operators';

import { parseProjectId, projectIdForChange } from '~/helpers';
import { AgentExperimentResultRow, AgentsApi } from '~/services/agents-api';
import { ui } from '~/services/ui';

import { agentByRef$, count, intFlag, money } from './shared';

/* Instruction versions and A/B experiments (plan 67 B). */

export const listVersions = (
  ref: string,
  cmd: { project?: string; show?: string; json?: boolean },
) => {
  const show = intFlag(cmd.show, '--show', 1);
  return lastValueFrom(
    parseProjectId(cmd.project).pipe(
      switchMap((projectId) => agentByRef$(projectId, ref)),
      switchMap((agent) => AgentsApi.instructionVersions(agent.id)),
      tap((versions) => {
        if (show !== undefined) {
          const v = versions.find((x) => x.version === show);
          if (!v)
            throw new Error(
              `No version ${show} - gcli agent:versions ${ref} lists them`,
            );
          return cmd.json
            ? ui.print(JSON.stringify(v, null, 2))
            : ui.print(v.instructions ?? '');
        }
        if (cmd.json) return ui.print(JSON.stringify(versions, null, 2));
        if (!versions.length) return ui.info('No instruction versions yet');
        ui.table(
          versions.map((v) => ({
            version: `${v.version}${v.current ? ' (current)' : ''}`,
            note: v.note ?? '',
            by: v.createdBy ?? '',
            created: v.createdAt ?? '',
            chars: count((v.instructions ?? '').length),
          })),
        );
        ui.info(
          `Read one: gcli agent:versions ${ref} --show <n>; go back: gcli agent:restore ${ref} <n>`,
        );
      }),
    ),
  );
};

export const restore = (
  ref: string,
  version: string,
  cmd: { project?: string; note?: string; json?: boolean },
) => {
  const v = intFlag(version, '<version>', 1)!;
  return lastValueFrom(
    projectIdForChange(cmd.project).pipe(
      switchMap((projectId) => agentByRef$(projectId, ref)),
      switchMap((agent) =>
        AgentsApi.restoreInstructions(agent.id, v, cmd.note),
      ),
      tap((agent) => {
        if (cmd.json) return ui.print(JSON.stringify(agent, null, 2));
        ui.success(
          `Agent "${agent.name}" uses the instructions of version ${v} again (now version ${agent.instructionVersion ?? '?'})`,
          'agent',
        );
      }),
    ),
  );
};

export const experimentArgs = (cmd: {
  versionB?: string;
  split?: string;
  stop?: boolean;
}) => {
  if (cmd.stop) {
    if (cmd.versionB !== undefined || cmd.split !== undefined) {
      throw new Error('--stop goes alone (no --version-b / --split)');
    }
    return { active: false };
  }
  if (cmd.versionB === undefined || cmd.split === undefined) {
    throw new Error(
      'Start with --version-b <n> --split <1-99> (% of new conversations on B), or end it with --stop',
    );
  }
  return {
    active: true,
    versionB: intFlag(cmd.versionB, '--version-b', 1),
    split: intFlag(cmd.split, '--split', 1, 99),
  };
};

export const experiment = (
  ref: string,
  cmd: {
    project?: string;
    versionB?: string;
    split?: string;
    stop?: boolean;
    json?: boolean;
  },
) => {
  const args = experimentArgs(cmd);
  return lastValueFrom(
    projectIdForChange(cmd.project).pipe(
      switchMap((projectId) => agentByRef$(projectId, ref)),
      switchMap((agent) =>
        AgentsApi.setExperiment(
          agent.id,
          args.active,
          args.versionB,
          args.split,
        ),
      ),
      tap((agent) => {
        if (cmd.json) return ui.print(JSON.stringify(agent, null, 2));
        ui.success(
          args.active
            ? `Experiment on "${agent.name}": ${args.split}% of new conversations get version ${args.versionB}, the rest version ${agent.instructionVersion ?? 'current'} - results: gcli agent:experiment:results ${ref}`
            : `Experiment on "${agent.name}" stopped - every new conversation gets version ${agent.instructionVersion ?? 'current'}`,
          'agent',
        );
      }),
    ),
  );
};

/** One row per arm: what it cost per answer and how visitors rated it. */
export const armRows = (
  result: AgentExperimentResultRow,
  currency?: string | null,
) =>
  (result.arms ?? []).map((a) => ({
    arm:
      a.version === result.versionB
        ? 'B'
        : a.version === result.versionA
          ? 'A'
          : '',
    version: String(a.version),
    conversations: count(a.conversations),
    answers: count(a.answers),
    tokens: count(a.totalTokens),
    cost: money(a.costAmount, currency),
    'cost/answer': money(a.costPerAnswer, currency),
    satisfaction:
      a.feedback?.satisfaction == null
        ? 'no ratings'
        : `${Math.round(a.feedback.satisfaction * 100)}% (${a.feedback.up ?? 0} up, ${a.feedback.down ?? 0} down)`,
  }));

export const experimentResults = (
  ref: string,
  cmd: { project?: string; days?: string; json?: boolean },
) => {
  const days = intFlag(cmd.days, '--days', 1, 400);
  return lastValueFrom(
    parseProjectId(cmd.project).pipe(
      switchMap((projectId) =>
        agentByRef$(projectId, ref).pipe(
          switchMap((agent) =>
            AgentsApi.experiment(agent.id, days).pipe(
              // the result carries no currency: the usage report has it
              switchMap((result) =>
                AgentsApi.usage({ projectId, agentId: agent.id, days: 1 }).pipe(
                  map((u) => u?.currency ?? null),
                  catchError(() => of(null)),
                  map((currency) => ({ result, currency })),
                ),
              ),
            ),
          ),
        ),
      ),
      tap(({ result, currency }) => {
        if (cmd.json) return ui.print(JSON.stringify(result, null, 2));
        ui.summary([
          ['Experiment', result?.active ? 'running' : 'not running'],
          [
            'Versions',
            result?.versionB != null
              ? `A ${result.versionA ?? '?'} / B ${result.versionB} (${result.split ?? '?'}% to B)`
              : null,
          ],
          ['Started', result?.startedAt ?? null],
        ]);
        ui.print('');
        ui.table(armRows(result ?? {}, currency));
      }),
    ),
  );
};
