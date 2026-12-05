import { map } from 'rxjs/operators';

import { GraphqlClienAPI } from './gql-client';

/** Project agents + embedding (graphql-server plan 51) for `gcli agent:*`. */

export interface ProjectAgentRow {
  id: string;
  name: string;
  type: string;
  description?: string | null;
  instructions?: string | null;
  tools?: string[] | null;
  isActive?: boolean | null;
  modelName?: string | null;
  mcpLambdaId?: string | null;
  mcpLambdaName?: string | null;
  embed?: {
    published?: boolean | null;
    identity?: string | null;
    allowedOrigins?: string[] | null;
    welcome?: string | null;
    publishedAt?: string | null;
  } | null;
}

export interface AgentKeyRow {
  id: string;
  name: string;
  kind: string;
  keyPrefix?: string | null;
  scopes?: string[] | null;
  agents?: string[] | null;
  allowedOrigins?: string[] | null;
  createdAt?: string | null;
  expiresAt?: string | null;
  lastUsedAt?: string | null;
  revokedAt?: string | null;
}

/** A project skill (graphql-server plan 52) for `gcli agent:skill:*`. */
export interface ProjectSkillRow {
  id: string;
  name: string;
  title?: string | null;
  description?: string | null;
  instructions?: string | null;
  examples?: string[] | null;
  projectDefault?: boolean | null;
  version?: number | null;
  usedBy?: number | null;
  updatedAt?: string | null;
}

/** One skill of an agent: `always` in its prompt, `auto` loaded on demand. */
export interface AgentSkillInput {
  skillId: string;
  mode?: 'always' | 'auto';
}

const AGENT = `id name type description instructions tools isActive modelName mcpLambdaId mcpLambdaName
  embed { published identity allowedOrigins welcome publishedAt }`;
const SKILL =
  'id name title description instructions examples projectDefault version usedBy updatedAt';
const KEY =
  'id name kind keyPrefix scopes agents allowedOrigins createdAt expiresAt lastUsedAt revokedAt';

const q = <T>(
  query: string,
  variables: Record<string, unknown>,
  field: string,
) =>
  GraphqlClienAPI.query<Record<string, T>>({ query, variables }).pipe(
    map((res) => res[field]),
  );

export const AgentsApi = {
  list: (projectId: string) =>
    q<ProjectAgentRow[]>(
      `query ($projectId: String!) { listProjectAgents(projectId: $projectId) { ${AGENT} } }`,
      { projectId },
      'listProjectAgents',
    ).pipe(map((list) => list ?? [])),
  mcpServers: (projectId: string) =>
    q<{ id: string; name: string; toolCount?: number }[]>(
      `query ($projectId: String!) { listProjectMcpServers(projectId: $projectId) { id name toolCount } }`,
      { projectId },
      'listProjectMcpServers',
    ).pipe(map((list) => list ?? [])),
  create: (projectId: string, payload: Record<string, unknown>) =>
    q<ProjectAgentRow>(
      `mutation ($projectId: String!, $payload: CreateProjectAgentInput!) { createProjectAgent(projectId: $projectId, payload: $payload) { ${AGENT} } }`,
      { projectId, payload },
      'createProjectAgent',
    ),
  update: (id: string, payload: Record<string, unknown>) =>
    q<ProjectAgentRow>(
      `mutation ($id: String!, $payload: UpdateProjectAgentInput!) { updateProjectAgent(id: $id, payload: $payload) { ${AGENT} } }`,
      { id, payload },
      'updateProjectAgent',
    ),
  remove: (id: string) =>
    q<boolean>(
      `mutation ($id: String!) { deleteProjectAgent(id: $id) }`,
      { id },
      'deleteProjectAgent',
    ),
  embed: (agentId: string, embed: Record<string, unknown>) =>
    q<ProjectAgentRow>(
      `mutation ($agentId: String!, $embed: AgentEmbedInput!) { updateAgentEmbed(agentId: $agentId, embed: $embed) { ${AGENT} } }`,
      { agentId, embed },
      'updateAgentEmbed',
    ),
  keys: (projectId: string) =>
    q<AgentKeyRow[]>(
      `query ($projectId: String!) { listAgentKeys(projectId: $projectId) { ${KEY} } }`,
      { projectId },
      'listAgentKeys',
    ).pipe(map((list) => list ?? [])),
  createKey: (input: {
    projectId: string;
    name: string;
    kind: string;
    scopes?: string[];
    agents?: string[];
    allowedOrigins?: string[];
    expiresAt?: string;
  }) =>
    q<{ key: string; agentKey: AgentKeyRow }>(
      `mutation ($projectId: String!, $name: String!, $kind: String!, $scopes: [String], $agents: [String], $allowedOrigins: [String], $expiresAt: String) {
        createAgentKey(projectId: $projectId, name: $name, kind: $kind, scopes: $scopes, agents: $agents, allowedOrigins: $allowedOrigins, expiresAt: $expiresAt) { key agentKey { ${KEY} } } }`,
      input,
      'createAgentKey',
    ),
  revokeKey: (id: string, revokeSessions: boolean) =>
    q<AgentKeyRow>(
      `mutation ($id: String!, $revokeSessions: Boolean) { revokeAgentKey(id: $id, revokeSessions: $revokeSessions) { ${KEY} } }`,
      { id, revokeSessions },
      'revokeAgentKey',
    ),
  skills: (projectId: string) =>
    q<ProjectSkillRow[]>(
      `query ($projectId: String!) { projectSkills(projectId: $projectId) { ${SKILL} } }`,
      { projectId },
      'projectSkills',
    ).pipe(map((list) => list ?? [])),
  createSkill: (projectId: string, skill: Record<string, unknown>) =>
    q<ProjectSkillRow>(
      `mutation ($projectId: String!, $skill: SkillInput!) { createProjectSkill(projectId: $projectId, skill: $skill) { ${SKILL} } }`,
      { projectId, skill },
      'createProjectSkill',
    ),
  updateSkill: (id: string, skill: Record<string, unknown>) =>
    q<ProjectSkillRow>(
      `mutation ($id: String!, $skill: SkillInput!) { updateProjectSkill(id: $id, skill: $skill) { ${SKILL} } }`,
      { id, skill },
      'updateProjectSkill',
    ),
  removeSkill: (id: string) =>
    q<boolean>(
      `mutation ($id: String!) { deleteProjectSkill(id: $id) }`,
      { id },
      'deleteProjectSkill',
    ),
  setAgentSkills: (
    agentId: string,
    skills: AgentSkillInput[],
    useProjectSkills?: boolean,
  ) =>
    q<boolean>(
      `mutation ($agentId: String!, $skills: [AgentSkillInput!]!, $useProjectSkills: Boolean) { setAgentSkills(agentId: $agentId, skills: $skills, useProjectSkills: $useProjectSkills) }`,
      { agentId, skills, useProjectSkills },
      'setAgentSkills',
    ),
};
