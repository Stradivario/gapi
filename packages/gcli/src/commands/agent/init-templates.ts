/*
 * Sample server routes written by `gcli agent:init` (plan 67 J). gcli is
 * bundled into one file, so the templates are string constants here, never
 * files on disk.
 *
 * Both routes read LAMBFORGE_API_KEY (a project API key, lfk_; the key
 * knows its project) and LAMBFORGE_AGENT (the agent's id) from the
 * environment and use @lambforge/sdk (plan 68). The session route answers
 * GET and POST: <lambforge-agent-chat token-url> fetches it with GET
 * (credentials included) and expects { token, expiresAt }.
 */

export const FRAMEWORKS = ['express', 'next', 'fastify', 'node'] as const;
export type Framework = (typeof FRAMEWORKS)[number];

export interface SampleFile {
  /** relative to --dir */
  path: string;
  content: string;
}

const HEADER = (framework: string) =>
  [
    `// Lambforge agent routes for ${framework} - written by gcli agent:init.`,
    '// Needs LAMBFORGE_API_KEY (a project API key, lfk_) and LAMBFORGE_AGENT in',
    '// the environment (.env). The key stays on this server - never send it to',
    '// a browser.',
  ].join('\n');

const CLIENT = (ts: boolean) => {
  const bang = ts ? '!' : '';
  return `import { Lambforge } from '@lambforge/sdk';
import { lastValueFrom } from 'rxjs';

// created on first use, so a build without the variables does not fail
let lf${ts ? ': Lambforge | undefined' : ''};
const lambforge = () =>
  (lf ??= new Lambforge({ apiKey: process.env.LAMBFORGE_API_KEY${bang} }));
const AGENT = process.env.LAMBFORGE_AGENT${bang};`;
};

const EXPRESS = `${HEADER('Express')}
// Mount it: app.use(lambforgeAgentRoutes);
// Run with the .env loaded: node --env-file=.env server.mjs
import { Router } from 'express';
${CLIENT(false)}

// TODO: your signed-in user's stable id (your session / auth middleware)
const currentUserId = (req) => req.user?.id;

export const lambforgeAgentRoutes = Router();

// A chat session for the signed-in user; <lambforge-agent-chat
// token-url="/api/agent-session"> calls it and renews it before it expires.
const session = async (req, res) => {
  const userId = currentUserId(req);
  if (!userId) return res.status(401).json({ error: 'sign in first' });
  try {
    const { token, expiresAt } = await lastValueFrom(
      lambforge().agents.sessions.create({ subject: String(userId), agents: [AGENT] }),
    );
    res.json({ token, expiresAt });
  } catch (e) {
    res.status(502).json({ error: e.message, hint: e.hint });
  }
};
lambforgeAgentRoutes.get('/api/agent-session', session);
lambforgeAgentRoutes.post('/api/agent-session', session);

// What the agent cost (tokens, money, conversations) for
// <lambforge-agent-usage usage-url="/api/agent-usage">.
// TODO: allow only your admins here.
lambforgeAgentRoutes.get('/api/agent-usage', async (req, res) => {
  if (!currentUserId(req)) return res.status(401).json({ error: 'sign in first' });
  try {
    const days = Number(req.query.days) || undefined;
    res.json(await lastValueFrom(lambforge().ai.usage({ agentId: AGENT, days })));
  } catch (e) {
    res.status(502).json({ error: e.message, hint: e.hint });
  }
});
`;

const FASTIFY = `${HEADER('Fastify')}
// Register it: app.register(lambforgeAgentRoutes);
// Run with the .env loaded: node --env-file=.env server.mjs
${CLIENT(false)}

// TODO: your signed-in user's stable id (your session / auth plugin)
const currentUserId = (request) => request.user?.id;

export async function lambforgeAgentRoutes(app) {
  // A chat session for the signed-in user; <lambforge-agent-chat
  // token-url="/api/agent-session"> calls it and renews it before it expires.
  const session = async (request, reply) => {
    const userId = currentUserId(request);
    if (!userId) return reply.code(401).send({ error: 'sign in first' });
    try {
      const { token, expiresAt } = await lastValueFrom(
        lambforge().agents.sessions.create({ subject: String(userId), agents: [AGENT] }),
      );
      return { token, expiresAt };
    } catch (e) {
      return reply.code(502).send({ error: e.message, hint: e.hint });
    }
  };
  app.get('/api/agent-session', session);
  app.post('/api/agent-session', session);

  // What the agent cost, for <lambforge-agent-usage usage-url="/api/agent-usage">.
  // TODO: allow only your admins here.
  app.get('/api/agent-usage', async (request, reply) => {
    if (!currentUserId(request))
      return reply.code(401).send({ error: 'sign in first' });
    try {
      const days = Number(request.query.days) || undefined;
      return await lastValueFrom(lambforge().ai.usage({ agentId: AGENT, days }));
    } catch (e) {
      return reply.code(502).send({ error: e.message, hint: e.hint });
    }
  });
}
`;

const NODE = `${HEADER('Node (node:http)')}
// Use it in your server:
//   http.createServer(async (req, res) => {
//     if (await handleLambforgeAgent(req, res)) return;
//     ...your other routes
//   });
// Run with the .env loaded: node --env-file=.env server.mjs
${CLIENT(false)}

// TODO: your signed-in user's stable id (from your session cookie / token)
const currentUserId = (req) => undefined;

const json = (res, status, body) => {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
};

/** Answers /api/agent-session and /api/agent-usage; false for anything else. */
export async function handleLambforgeAgent(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const session =
    url.pathname === '/api/agent-session' && ['GET', 'POST'].includes(req.method);
  const usage = url.pathname === '/api/agent-usage' && req.method === 'GET';
  if (!session && !usage) return false;
  const userId = currentUserId(req);
  if (!userId) {
    json(res, 401, { error: 'sign in first' });
    return true;
  }
  try {
    if (session) {
      // <lambforge-agent-chat token-url="/api/agent-session"> calls this
      const { token, expiresAt } = await lastValueFrom(
        lambforge().agents.sessions.create({ subject: String(userId), agents: [AGENT] }),
      );
      json(res, 200, { token, expiresAt });
    } else {
      // <lambforge-agent-usage usage-url="/api/agent-usage"> - TODO: admins only
      const days = Number(url.searchParams.get('days')) || undefined;
      json(res, 200, await lastValueFrom(lambforge().ai.usage({ agentId: AGENT, days })));
    }
  } catch (e) {
    json(res, 502, { error: e.message, hint: e.hint });
  }
  return true;
}
`;

const NEXT_USER = (ts: boolean) =>
  `// TODO: your signed-in user's stable id (next-auth, your session cookie...)
async function currentUserId(request${ts ? ': Request' : ''})${ts ? ': Promise<string | undefined>' : ''} {
  return undefined;
}`;

const NEXT_ERROR = (ts: boolean) =>
  `const failed = (e${ts ? ': unknown' : ''}) =>
  Response.json(
    { error: (e${ts ? ' as Error' : ''}).message, hint: (e${ts ? ' as { hint?: string }' : ''}).hint },
    { status: 502 },
  );`;

const NEXT_SESSION = (ts: boolean) => `${HEADER('Next.js (app router)')}
// <lambforge-agent-chat token-url="/api/agent-session"> calls this (GET) and
// renews the session before it expires.
${CLIENT(ts)}

export const dynamic = 'force-dynamic';

${NEXT_USER(ts)}

${NEXT_ERROR(ts)}

export async function GET(request${ts ? ': Request' : ''}) {
  const userId = await currentUserId(request);
  if (!userId) return Response.json({ error: 'sign in first' }, { status: 401 });
  try {
    const { token, expiresAt } = await lastValueFrom(
      lambforge().agents.sessions.create({ subject: String(userId), agents: [AGENT] }),
    );
    return Response.json({ token, expiresAt });
  } catch (e) {
    return failed(e);
  }
}

export const POST = GET;
`;

const NEXT_USAGE = (ts: boolean) => `${HEADER('Next.js (app router)')}
// What the agent cost (tokens, money, conversations) for
// <lambforge-agent-usage usage-url="/api/agent-usage">.
${CLIENT(ts)}

export const dynamic = 'force-dynamic';

${NEXT_USER(ts)}

${NEXT_ERROR(ts)}

// TODO: allow only your admins here.
export async function GET(request${ts ? ': Request' : ''}) {
  if (!(await currentUserId(request)))
    return Response.json({ error: 'sign in first' }, { status: 401 });
  try {
    const days = Number(new URL(request.url).searchParams.get('days')) || undefined;
    return Response.json(
      await lastValueFrom(lambforge().ai.usage({ agentId: AGENT, days })),
    );
  } catch (e) {
    return failed(e);
  }
}
`;

/**
 * The files for a framework. Next.js: `app/` (or `src/app/` when the
 * project has one) route handlers, TypeScript when there is a tsconfig.json;
 * the others: one ES module with both routes.
 */
export function sampleFiles(
  framework: Framework,
  project: { typescript: boolean; srcApp: boolean },
): SampleFile[] {
  switch (framework) {
    case 'next': {
      const base = project.srcApp ? 'src/app/api' : 'app/api';
      const ext = project.typescript ? 'ts' : 'js';
      return [
        {
          path: `${base}/agent-session/route.${ext}`,
          content: NEXT_SESSION(project.typescript),
        },
        {
          path: `${base}/agent-usage/route.${ext}`,
          content: NEXT_USAGE(project.typescript),
        },
      ];
    }
    case 'express':
      return [{ path: 'lambforge-agent.routes.mjs', content: EXPRESS }];
    case 'fastify':
      return [{ path: 'lambforge-agent.routes.mjs', content: FASTIFY }];
    default:
      return [{ path: 'lambforge-agent.mjs', content: NODE }];
  }
}

/** The browser side: the chat and the usage view. */
export const browserSnippet = (agentName: string) =>
  [
    '<!-- the chat: asks your server for a session -->',
    '<script src="https://cdn.jsdelivr.net/npm/@lambforge/agent-chat/dist/agent-chat.js"></script>',
    `<lambforge-agent-chat token-url="/api/agent-session" agent="${agentName.replace(/"/g, '&quot;')}"></lambforge-agent-chat>`,
    '',
    '<!-- what the agent cost (for your admins) -->',
    '<script src="https://cdn.jsdelivr.net/npm/@lambforge/agent-chat/dist/agent-usage.js"></script>',
    '<lambforge-agent-usage usage-url="/api/agent-usage"></lambforge-agent-usage>',
    '',
    "<!-- with a bundler instead of the CDN: import '@lambforge/agent-chat'; -->",
  ].join('\n');
