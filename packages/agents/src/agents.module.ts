import {
  Container,
  Module,
  ModuleWithProviders,
  ON_REQUEST_HANDLER,
} from '@gapi/core';
import { firstValueFrom } from 'rxjs';

import {
  AgentAssertionGuard,
  SignedInAgentGuard,
} from './agent-assertion.guard';
import { AgentSessionController } from './agent-session.controller';
import { AgentsService } from './agents.service';
import { AGENTS_OPTIONS, AgentsOptions } from './agents.tokens';

/**
 * What `AgentsModule.forRoot` registers - providers, and the
 * `agentSession` query only with an apiKey (exported for tests).
 */
export function agentsModuleConfig(options: AgentsOptions) {
  if (!options?.projectId) {
    throw new Error('AgentsModule.forRoot: projectId is required');
  }
  if (options.apiKey && !options.subject) {
    throw new Error(
      'AgentsModule.forRoot: with an apiKey give subject(context) - who the session is for',
    );
  }
  return {
    providers: [
      { provide: AGENTS_OPTIONS, useValue: options },
      AgentsService,
      AgentAssertionGuard,
      SignedInAgentGuard,
      ...(options.context
        ? [
            {
              provide: ON_REQUEST_HANDLER,
              useFactory:
                () =>
                (
                  next: (context: unknown) => unknown,
                  request: { headers?: Record<string, string> },
                ) =>
                  // the framework hook takes a Promise: convert at the end
                  firstValueFrom(
                    Container.get(AgentsService).context(
                      request?.headers?.authorization,
                    ),
                  ).then((context) => next(context)),
            },
          ]
        : []),
    ],
    controllers: options.apiKey ? [AgentSessionController] : [],
  };
}

@Module({})
export class AgentsModule {
  public static forRoot(options: AgentsOptions): ModuleWithProviders {
    return { module: AgentsModule, ...agentsModuleConfig(options) };
  }
}
