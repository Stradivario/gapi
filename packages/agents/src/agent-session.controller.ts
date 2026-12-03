import {
  Controller,
  GraphQLList,
  GraphQLString,
  Query,
  Type,
} from '@gapi/core';

import { AgentSessionType } from './agent-session.types';
import { AgentsService } from './agents.service';

/** Added to your schema by `AgentsModule.forRoot({ apiKey, subject })`. */
@Controller()
export class AgentSessionController {
  constructor(private agents: AgentsService) {}

  @Type(AgentSessionType)
  @Query({
    agents: { type: new GraphQLList(GraphQLString) },
  })
  agentSession(root, { agents }: { agents?: string[] }, context) {
    return this.agents.createSession(context, agents);
  }
}
