import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { defer, map, Observable, of } from 'rxjs';

import { discover, repoRoot, Unit } from '~/commands/repo/discover';
import { check, Finding } from '~/commands/repo/schema-check';
import { ReportedError } from '~/helpers';
import { ui } from '~/services/ui';

import { AppManifest, manifestProblem } from './manifest';

export const scopeOf = (app: Pick<AppManifest, 'slug'>) =>
  `marketplace[${app.slug}]`;

/** `from` names a lambda of the publisher's project: one of the lambdas of
    this repository. Without a single one here there is nothing to compare. */
function unknownLambdas(app: AppManifest, units: Unit[]): Finding[] {
  const names = new Set(
    units.map((u) => u.own.function?.name).filter((name) => !!name),
  );
  const unread = units.filter((u) => u.error).map((u) => u.file);
  const hint = unread.length ? ` (could not read ${unread.join(', ')})` : '';
  return !names.size
    ? []
    : app.lambdas.flatMap(({ from }, i) =>
        names.has(from)
          ? []
          : [
              {
                unit: '.',
                path: `marketplace.lambdas[${i}].from`,
                level: 'error' as const,
                message: `no lambforge.yaml here has a lambda "${from}"${hint}`,
              },
            ],
      );
}

/** What is wrong with the app: its shape first, and only when that is right
    the rules between its parts (the server's own). */
export function appFindings(app: AppManifest, units: Unit[]): Finding[] {
  const shape = check(
    '.',
    app,
    { $ref: '#/definitions/marketplace' },
    'marketplace',
  );
  if (shape.some((f) => f.level === 'error')) return shape;
  const problem = manifestProblem(app);
  return [
    ...shape,
    ...(problem
      ? [
          {
            unit: '.',
            path: 'marketplace',
            level: 'error' as const,
            message: problem,
          },
        ]
      : []),
    ...unknownLambdas(app, units),
  ];
}

/** The app of a repository: `marketplace:` of the lambforge.yaml at its root. */
function appOf(file: string, units: Unit[]): AppManifest {
  const unit = units.find((u) => u.id === '.');
  if (unit?.error) throw new Error(`${file}: ${unit.error}`);
  if (!unit?.own.marketplace)
    throw new Error(`${file} has no \`marketplace:\``);
  return unit.own.marketplace as AppManifest;
}

/** The app, checked; with a mistake everything wrong is printed and the
    command stops. Nothing is asked of the platform. */
export const checkedApp$ = (
  path?: string,
): Observable<{ root: string; app: AppManifest }> =>
  defer(() => of(repoRoot(path ?? process.cwd()))).pipe(
    map((root) => {
      const file = join(root, 'lambforge.yaml');
      if (!existsSync(file)) {
        throw new Error(
          `There is no ${file}. An app is described under \`marketplace:\` in the lambforge.yaml at the root of its repository`,
        );
      }
      const units = discover(root);
      const app = appOf(file, units);
      const findings = appFindings(app, units);
      const errors = findings.filter((f) => f.level === 'error');
      for (const { level, path: at, message } of findings) {
        ui[level === 'error' ? 'error' : 'warn'](message, at);
      }
      if (errors.length) {
        throw new ReportedError(`${errors.length} mistake(s) in the app`);
      }
      return { root, app };
    }),
  );
