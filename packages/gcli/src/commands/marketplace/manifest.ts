/**
 * The `marketplace:` section of a root lambforge.yaml: what an app in the
 * marketplace is made of (feature marketplace-apps).
 *
 * `manifestProblem` is a copy of the server's check. KEEP IN SYNC with
 * graphql-server-lambdas `src/app/marketplace-apps/manifest.ts`: the same
 * rules in the same order with the same words, so nobody hears about a
 * mistake only after sending it. The shape is in lambforge.schema.json.
 */
interface Belongs {
  sizes?: string[];
  extra?: string;
}

export interface AppExtra {
  id: string;
  name: string;
  needs?: string[];
  scopes?: string[];
  secret?: Record<string, string | Record<string, string>>;
}

export interface AppManifest {
  slug: string;
  version: string;
  name: string;
  license?: { version: string; text: string };
  changelog?: { version: string; date: string; news: string[] }[];
  sizes: { id: string }[];
  extras?: AppExtra[];
  plugins: (Belongs & { name: string })[];
  lambdas: (Belongs & {
    name: string;
    from: string;
    root?: boolean;
    graph?: string;
  })[];
  agents?: (Belongs & { name: string; from: string })[];
}

const SLUG = /^[a-z][a-z0-9-]{1,18}[a-z0-9]$/;
const VERSION = /^\d+\.\d+\.\d+$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
/** Nobody reads more. */
const MAX_LICENSE = 20_000;

/** All a key made for an app may ever be given. */
const KEY_SCOPES = [
  'agents:session',
  'embeddings:create',
  'storage:read',
  'storage:write',
  'storage:delete',
];

/** Is version `a` after version `b`? 1.10.0 is after 1.9.0. */
const isNewer = (a: string, b: string): boolean => {
  const [x, y] = [a, b].map((v) => v.split('.').map(Number));
  const at = x.findIndex((n, i) => n !== y[i]);
  return at >= 0 && x[at] > y[at];
};

/** Why this manifest can not be published, or null. */
export function manifestProblem(m: AppManifest): string | null {
  const names = (m?.lambdas ?? []).map((l) => l.name);
  if (!SLUG.test(m?.slug ?? '')) return 'slug: 3-20 of a-z, 0-9 and dashes';
  if (!VERSION.test(m.version ?? '')) return 'version: three numbers, 1.0.0';
  if (!DAY.test(m.license?.version ?? '') || !m.license?.text?.trim()) {
    return 'license: the day it was written and its text';
  }
  if (m.license.text.length > MAX_LICENSE) {
    return `license: at most ${MAX_LICENSE} characters`;
  }
  const told = m.changelog ?? [];
  if (told[0]?.version !== m.version) {
    return `changelog: begins with what ${m.version} brings`;
  }
  if (
    told.some((t) => !VERSION.test(t.version) || !t.date || !t.news?.length)
  ) {
    return 'changelog: each version has its number, date and news';
  }
  if (told.some((t, i) => i > 0 && !isNewer(told[i - 1].version, t.version))) {
    return 'changelog: the newest version first';
  }
  if (!m.sizes?.length) return 'sizes: at least one';
  if (!names.length || new Set(names).size !== names.length) {
    return 'lambdas: at least one, each with its own name';
  }
  if (m.lambdas.filter((l) => l.root).length !== 1) {
    return 'lambdas: exactly one is the root of the address';
  }
  if (m.lambdas.some((l) => l.graph && !names.includes(l.graph))) {
    return 'lambdas: `graph` names a lambda of the app';
  }
  const sizes = m.sizes.map((s) => s.id);
  const parts: Belongs[] = [
    ...(m.plugins ?? []),
    ...m.lambdas,
    ...(m.agents ?? []),
  ];
  if (parts.some((p) => p.sizes?.some((s) => !sizes.includes(s)))) {
    return 'a part names a size that is not there';
  }
  const extras = m.extras ?? [];
  const ids = extras.map((e) => e.id);
  const named = [
    ...parts.flatMap((p) => (p.extra ? [p.extra] : [])),
    ...extras.flatMap((e) => e.needs ?? []),
  ];
  if (named.some((id) => !ids.includes(id))) {
    return 'something names an extra that is not there';
  }
  if (m.lambdas.some((l) => l.root && l.extra)) {
    return 'lambdas: the root is always there';
  }
  const keyed = (id?: string) =>
    Object.values(extras.find((e) => e.id === id)?.secret ?? {}).includes(
      '{{agents.key}}',
    );
  const holders = extras.flatMap((e) =>
    Object.entries(e.secret ?? {})
      .filter(([, text]) => text === '{{agents.key}}')
      .map(([key]) => key),
  );
  if (new Set(holders).size > 1) {
    return `extras: an app has one key, not ${[...new Set(holders)].join(' and ')}`;
  }
  const opens = (e: AppExtra) =>
    keyed(e.id) || e.needs?.some((id) => keyed(id));
  const closed = extras.find((e) => e.scopes?.length && !opens(e));
  if (closed) return `extras: nothing holds the key of "${closed.name}"`;
  const lonely = (m.agents ?? []).find(
    ({ extra }) =>
      !keyed(extra) &&
      !extras.find((e) => e.id === extra)?.needs?.some((id) => keyed(id)),
  );
  if (lonely) return `agents: nothing holds the key of "${lonely.name}"`;
  return extras.some((e) => e.scopes?.some((s) => !KEY_SCOPES.includes(s)))
    ? `extras: the key of an app may do only ${KEY_SCOPES.join(', ')}`
    : null;
}
