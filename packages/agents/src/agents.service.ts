import { Inject, Injectable } from '@gapi/core';
import { Lambforge, SessionToken } from '@lambforge/agents';
import { verifyAgentAssertion } from '@lambforge/agents/node';
import { defer, from, isObservable, Observable, of, throwError } from 'rxjs';
import { catchError, map, switchMap, tap } from 'rxjs/operators';

import {
  AgentContext,
  AgentIdentity,
  AGENTS_OPTIONS,
  AgentsOptions,
  GraphqlContext,
  Lazy,
} from './agents.tokens';

const bearer = (authorization?: string | null) =>
  String(authorization ?? '')
    .replace(/^Bearer\s+/i, '')
    .trim();

const lazy$ = <T>(value: Lazy<T>): Observable<T> =>
  isObservable(value)
    ? (value as Observable<T>)
    : value instanceof Promise
      ? from(value)
      : of(value as T);

/** The raw Authorization header of a context, if the app put it there. */
const authorizationOf = (context: GraphqlContext): string | undefined =>
  context?.authorization ??
  context?.headers?.authorization ??
  context?.request?.headers?.authorization;

@Injectable()
export class AgentsService {
  /** created on first use; null = no apiKey */
  private sdk?: Lambforge | null;

  constructor(@Inject(AGENTS_OPTIONS) private options: AgentsOptions) {}

  /** The `@lambforge/agents` SDK (sessions, agents) - needs `apiKey`. */
  get lambforge(): Lambforge {
    if (this.sdk === undefined) {
      const { apiKey, projectId, url } = this.options;
      this.sdk = apiKey ? new Lambforge({ apiKey, projectId, url }) : null;
    }
    if (!this.sdk) {
      throw new Error('agents: give AgentsModule.forRoot an apiKey (lfk_...)');
    }
    return this.sdk;
  }

  /**
   * Is this header a Lambforge agent assertion (not your own users' token)?
   * Only reads the claims - `verify` checks the signature.
   */
  isAgentAssertion(authorization?: string | null): boolean {
    const parts = bearer(authorization).split('.');
    if (parts.length !== 3) return false;
    try {
      const payload = JSON.parse(
        Buffer.from(parts[1], 'base64url').toString('utf8'),
      );
      return payload?.iss === 'lambforge' && payload?.typ === 'agent-assertion';
    } catch {
      return false;
    }
  }

  /** Verifies an assertion: signature, issuer, expiry, project, audience. */
  verify(authorization: string): Observable<AgentIdentity> {
    return verifyAgentAssertion(authorization, {
      projectId: this.options.projectId,
      audience: this.options.audience,
      jwksUrl:
        this.options.jwksUrl ??
        (this.options.url
          ? `${this.options.url.replace(/\/$/, '')}/agents/jwks.json`
          : undefined),
    }) as Observable<AgentIdentity>;
  }

  /**
   * null when the header is not an agent assertion (your own sign-in, or a
   * visitor token forwarded by a `forward` agent - verify those as always);
   * the verified identity when it is; an error when it is one but invalid.
   */
  identify(authorization?: string | null): Observable<AgentIdentity | null> {
    return this.isAgentAssertion(authorization)
      ? this.verify(authorization as string)
      : of(null);
  }

  /** `{ agent, agentError }` for a GraphQL context - never errors. */
  context(authorization?: string | null): Observable<AgentContext> {
    return this.identify(authorization).pipe(
      map((agent): AgentContext => ({ agent })),
      catchError((e: Error) => of({ agent: null, agentError: e?.message })),
    );
  }

  /**
   * The identity of a resolver's context: the one the request handler put
   * there, else verified now from the context's Authorization header (and
   * stored on the context). Errors when there is none.
   */
  fromContext(context: AgentContext & GraphqlContext) {
    if (context?.agent) return of(context.agent);
    if (context?.agentError) {
      return throwError(() => new Error(context.agentError));
    }
    const authorization = authorizationOf(context);
    if (!this.isAgentAssertion(authorization)) {
      return throwError(
        () => new Error('agent-assertion: this field is for Lambforge agents'),
      );
    }
    return this.verify(authorization as string).pipe(
      tap((agent) => {
        if (context) context.agent = agent;
      }),
    );
  }

  /** The asked agents, never outside `options.agents` when that is set. */
  private agentsFor(asked?: string[] | null): { agents?: string[] } {
    const allowed = this.options.agents?.length ? this.options.agents : null;
    const wanted = (asked ?? []).filter(Boolean);
    const agents = allowed
      ? wanted.length
        ? wanted.filter((a) => allowed.includes(a))
        : allowed
      : wanted;
    if (allowed && wanted.length && !agents.length) {
      throw new Error('agent-session: none of these agents is allowed here');
    }
    return agents.length ? { agents } : {};
  }

  /** A chat session for the context's signed-in user (`Query.agentSession`). */
  createSession(
    context: GraphqlContext,
    agents?: string[] | null,
  ): Observable<SessionToken> {
    const { subject, claims, ttlSeconds } = this.options;
    if (!subject) {
      return throwError(
        () => new Error('agents: give AgentsModule.forRoot a subject'),
      );
    }
    return defer(() => lazy$(subject(context))).pipe(
      switchMap((sub) =>
        sub
          ? lazy$(claims ? claims(context) : null).pipe(
              switchMap((extra) =>
                this.lambforge.sessions.create({
                  subject: String(sub),
                  ...(extra ? { claims: extra } : {}),
                  ...this.agentsFor(agents),
                  ...(ttlSeconds ? { ttlSeconds } : {}),
                }),
              ),
            )
          : throwError(() => new Error('agent-session: sign in first')),
      ),
    );
  }
}
