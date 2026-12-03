import { CanActivateResolver, Injectable } from '@gapi/core';
import { lastValueFrom } from 'rxjs';
import { map } from 'rxjs/operators';

import { AgentsService } from './agents.service';
import { GraphqlContext } from './agents.tokens';

/*
 * Guards return a Promise on purpose: @rxdi/graphql recognises an Observable
 * guard result by `constructor === Observable` of ITS rxjs copy - an
 * Observable from another copy would be treated as "allowed". A rejected
 * Promise always refuses, with the reason as the GraphQL error.
 */

/**
 * The resolver runs only for a Lambforge agent with a valid signed identity
 * (`signed` agents, or `auto` without a visitor token). The identity is on
 * `context.agent`.
 */
@Injectable()
export class AgentAssertionGuard implements CanActivateResolver {
  constructor(private agents: AgentsService) {}

  canActivate(context: GraphqlContext): Promise<boolean> {
    return lastValueFrom(
      this.agents.fromContext(context).pipe(map(() => true)),
    );
  }
}

/** Like AgentAssertionGuard, and refuses anonymous visitors. */
@Injectable()
export class SignedInAgentGuard implements CanActivateResolver {
  constructor(private agents: AgentsService) {}

  canActivate(context: GraphqlContext): Promise<boolean> {
    return lastValueFrom(
      this.agents.fromContext(context).pipe(
        map((agent) => {
          if (agent.anonymous) {
            throw new Error('agent-assertion: sign in to use this');
          }
          return true;
        }),
      ),
    );
  }
}
