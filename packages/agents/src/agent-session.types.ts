import {
  GraphQLList,
  GraphQLNonNull,
  GraphQLObjectType,
  GraphQLString,
} from '@gapi/core';

export const AgentSessionAgentType = new GraphQLObjectType({
  name: 'AgentSessionAgent',
  fields: () => ({
    id: { type: new GraphQLNonNull(GraphQLString) },
    name: { type: new GraphQLNonNull(GraphQLString) },
    description: { type: GraphQLString },
    welcome: { type: GraphQLString },
    suggestions: { type: new GraphQLList(GraphQLString) },
  }),
});

export const AgentSessionType = new GraphQLObjectType({
  name: 'AgentSession',
  description:
    'A Lambforge agent chat session for the signed-in user: give `token` to <lambforge-agent-chat> / AgentClient (getToken).',
  fields: () => ({
    token: { type: new GraphQLNonNull(GraphQLString) },
    expiresAt: { type: GraphQLString },
    agents: { type: new GraphQLList(AgentSessionAgentType) },
  }),
});
