import { InjectionToken } from '@gapi/core';
import { Observable } from 'rxjs';

/**
 * Your app's GraphQL context - whatever your ON_REQUEST_HANDLER builds
 * (e.g. `{ user }`).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type GraphqlContext = Record<string, any>;

/** A value, or a promise / observable of it. */
export type Lazy<T> = T | Promise<T> | Observable<T>;

/** Who an agent is asking for - what Lambforge signed for one tool call. */
export interface AgentIdentity {
  /** your user's id (`anon:<device>` for anonymous visitors) */
  subject: string;
  projectId: string;
  agent: { id: string; name: string };
  conversationId: string;
  anonymous: boolean;
  /** the claims your server (or the sign-in provider) put on the session */
  claims: Record<string, unknown>;
  expiresAt: Date;
}

/** What `AgentsModule` puts on the GraphQL context (`context: true`). */
export interface AgentContext {
  /** null = the request did not come from an agent with a signed identity */
  agent?: AgentIdentity | null;
  /** an agent assertion was sent but refused (expired, bad signature, ...) */
  agentError?: string;
}

export interface AgentsOptions {
  /** your Lambforge project id - assertions for other projects are refused */
  projectId: string;
  /** your MCP server's URL as Lambforge calls it; checked when given */
  audience?: string;
  /** default https://api.lambforge.com (sessions) and its /agents/jwks.json */
  url?: string;
  jwksUrl?: string;
  /**
   * Register an ON_REQUEST_HANDLER that puts `agent` / `agentError` on the
   * GraphQL context. Leave it off when your app has its own handler - call
   * `AgentsService.identify()` there instead.
   */
  context?: boolean;
  /**
   * A secret agent key (`lfk_...`, scope `agents:session`). With `subject`
   * it adds `Query.agentSession` to your schema: your signed-in user gets a
   * chat session for the browser (`<lambforge-agent-chat token-url>` or
   * `AgentClient({ getToken })`).
   */
  apiKey?: string;
  /** your user's id from the GraphQL context; null = refused */
  subject?: (context: GraphqlContext) => Lazy<string | null | undefined>;
  /** small facts the agent's MCP server receives with every call */
  claims?: (
    context: GraphqlContext,
  ) => Lazy<Record<string, unknown> | null | undefined>;
  /** the agents a session may use (default: every published agent the key allows) */
  agents?: string[];
  /** session lifetime, 300..3600 (default 3600) */
  ttlSeconds?: number;
}

export const AGENTS_OPTIONS = new InjectionToken<AgentsOptions>(
  'gapi-agents-options',
);
