import { map } from 'rxjs/operators';

import { GraphqlClienAPI } from './gql-client';

/** Project agents + embedding (graphql-server plan 51) for `gcli agent:*`. */

export interface ProjectAgentRow {
  id: string;
  name: string;
  type: string;
  /** chat, or audio = it turns sound into text */
  kind?: string | null;
  language?: string | null;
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
  /** knowledge collections opened with the skill (S2) */
  knowledge?: string[] | null;
  version?: number | null;
  usedBy?: number | null;
  updatedAt?: string | null;
}

/** A knowledge collection (plan 52 S2) for `gcli agent:knowledge:*`. */
export interface KnowledgeCollectionRow {
  id: string;
  name: string;
  title?: string | null;
  description?: string | null;
  builtIn?: boolean | null;
  items?: number | null;
  usedByAgents?: number | null;
  usedBySkills?: number | null;
  updatedAt?: string | null;
}

export interface KnowledgeItemRow {
  id: string;
  collection: string;
  title: string;
  text: string;
  label?: string | null;
  updatedAt?: string | null;
}

export interface KnowledgeSyncResult {
  added: number;
  updated: number;
  removed: number;
  unchanged: number;
}

/** One skill of an agent: `always` in its prompt, `auto` loaded on demand. */
export interface AgentSkillInput {
  skillId: string;
  mode?: 'always' | 'auto';
}

/* ---------------------------------------------- plan 67: usage and cost */

export interface AgentUsageTotalsRow {
  totalTokens?: number | null;
  promptTokens?: number | null;
  completionTokens?: number | null;
  cachedTokens?: number | null;
  costAmount?: number | null;
  listCostAmount?: number | null;
  conversations?: number | null;
  requests?: number | null;
}

export interface AgentUsageReport {
  from?: string | null;
  to?: string | null;
  currency?: string | null;
  totals?: AgentUsageTotalsRow | null;
  days?: (AgentUsageTotalsRow & { date: string })[] | null;
  agents?:
    | (AgentUsageTotalsRow & {
        agentId: string;
        name?: string | null;
        modelName?: string | null;
      })[]
    | null;
  models?: (AgentUsageTotalsRow & { modelName: string })[] | null;
  subjects?: (AgentUsageTotalsRow & { subject: string })[] | null;
  tags?: (AgentUsageTotalsRow & { key: string; value: string })[] | null;
}

export interface AgentUsageQuery {
  projectId: string;
  agentId?: string;
  subject?: string;
  tag?: string;
  groupByTag?: string;
  days?: number;
  from?: string;
  to?: string;
  fillDays?: boolean;
}

export interface AgentConversationUsageRow {
  id: string;
  agentId?: string | null;
  subject?: string | null;
  tags?: Record<string, string> | null;
  title?: string | null;
  kind?: string | null;
  instructionVersion?: number | null;
  messageCount?: number | null;
  models?: string[] | null;
  createdAt?: string | null;
  lastMessageAt?: string | null;
  usage?: AgentUsageTotalsRow | null;
}

export interface AgentBudgetRow {
  id: string;
  scope: string;
  subject?: string | null;
  tagKey?: string | null;
  tagValue?: string | null;
  daily?: number | null;
  monthly?: number | null;
  updatedAt?: string | null;
}

export interface AgentBudgetInput {
  scope: 'default' | 'subject' | 'tag';
  subject?: string;
  tagKey?: string;
  tagValue?: string;
  daily?: number | null;
  monthly?: number | null;
}

export interface AgentBudgetStatusRow {
  currency?: string | null;
  windows?:
    | {
        scope?: string | null;
        target?: string | null;
        period?: string | null;
        spent?: number | null;
        reserved?: number | null;
        cap?: number | null;
        remaining?: number | null;
      }[]
    | null;
}

export interface AgentWebhookDeliveryRow {
  id: string;
  webhookId?: string | null;
  eventId?: string | null;
  event?: string | null;
  status?: string | null;
  attempts?: number | null;
  lastStatus?: number | null;
  lastError?: string | null;
  durationMs?: number | null;
  createdAt?: string | null;
  deliveredAt?: string | null;
  nextAttemptAt?: string | null;
  payload?: unknown;
}

export interface AgentWebhookRow {
  id: string;
  name?: string | null;
  url?: string | null;
  events?: string[] | null;
  agentIds?: string[] | null;
  includeText?: boolean | null;
  active?: boolean | null;
  secretPrefix?: string | null;
  failureCount?: number | null;
  disabledReason?: string | null;
  lastDelivery?: AgentWebhookDeliveryRow | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface AgentWebhookInput {
  name?: string;
  url?: string;
  events?: string[];
  agentIds?: string[];
  includeText?: boolean;
  active?: boolean;
}

export interface AgentInstructionVersionRow {
  version: number;
  instructions?: string | null;
  note?: string | null;
  createdBy?: string | null;
  createdAt?: string | null;
  current?: boolean | null;
}

export interface AgentFeedbackTotalsRow {
  up?: number | null;
  down?: number | null;
  satisfaction?: number | null;
}

export interface AgentExperimentArmRow {
  version: number;
  conversations?: number | null;
  answers?: number | null;
  totalTokens?: number | null;
  costAmount?: number | null;
  listCostAmount?: number | null;
  costPerAnswer?: number | null;
  feedback?: AgentFeedbackTotalsRow | null;
}

export interface AgentExperimentResultRow {
  active?: boolean | null;
  versionA?: number | null;
  versionB?: number | null;
  split?: number | null;
  startedAt?: string | null;
  arms?: AgentExperimentArmRow[] | null;
}

export interface ProjectAgentWithVersionRow extends ProjectAgentRow {
  instructionVersion?: number | null;
  experiment?: {
    active?: boolean | null;
    versionB?: number | null;
    split?: number | null;
    startedAt?: string | null;
  } | null;
}

const AGENT = `id name type kind language description instructions tools isActive modelName mcpLambdaId mcpLambdaName
  embed { published identity allowedOrigins welcome publishedAt }`;
const SKILL =
  'id name title description instructions examples projectDefault knowledge version usedBy updatedAt';
const COLLECTION =
  'id name title description builtIn items usedByAgents usedBySkills updatedAt';
const KEY =
  'id name kind keyPrefix scopes agents allowedOrigins createdAt expiresAt lastUsedAt revokedAt';

const USAGE_TOTALS =
  'totalTokens promptTokens completionTokens cachedTokens costAmount listCostAmount conversations requests';
const USAGE = `from to currency totals { ${USAGE_TOTALS} } days { date ${USAGE_TOTALS} }
  agents { agentId name modelName ${USAGE_TOTALS} } models { modelName ${USAGE_TOTALS} }
  subjects { subject ${USAGE_TOTALS} } tags { key value ${USAGE_TOTALS} }`;
const CONVERSATION_USAGE = `id agentId subject tags title kind instructionVersion messageCount models createdAt lastMessageAt usage { ${USAGE_TOTALS} }`;
const BUDGET = 'id scope subject tagKey tagValue daily monthly updatedAt';
const DELIVERY =
  'id webhookId eventId event status attempts lastStatus lastError durationMs createdAt deliveredAt nextAttemptAt';
const WEBHOOK = `id name url events agentIds includeText active secretPrefix failureCount disabledReason createdAt updatedAt lastDelivery { ${DELIVERY} }`;
const AGENT_VERSION = `${AGENT} instructionVersion experiment { active versionB split startedAt }`;
const FEEDBACK = 'up down satisfaction';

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
  /** The full new scope list and/or a new name; the key itself stays the same. */
  updateKey: (
    id: string,
    input: { name?: string; scopes?: string[]; agents?: string[] },
  ) =>
    q<AgentKeyRow>(
      `mutation ($id: String!, $name: String, $scopes: [String], $agents: [String]) { updateAgentKey(id: $id, name: $name, scopes: $scopes, agents: $agents) { ${KEY} } }`,
      { id, ...input },
      'updateAgentKey',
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
  collections: (projectId: string) =>
    q<KnowledgeCollectionRow[]>(
      `query ($projectId: String!) { knowledgeCollections(projectId: $projectId) { ${COLLECTION} } }`,
      { projectId },
      'knowledgeCollections',
    ).pipe(map((list) => list ?? [])),
  createCollection: (
    projectId: string,
    collection: { name?: string; title?: string; description?: string },
  ) =>
    q<KnowledgeCollectionRow>(
      `mutation ($projectId: String!, $collection: KnowledgeCollectionInput!) { createKnowledgeCollection(projectId: $projectId, collection: $collection) { ${COLLECTION} } }`,
      { projectId, collection },
      'createKnowledgeCollection',
    ),
  deleteCollection: (projectId: string, name: string) =>
    q<boolean>(
      `mutation ($projectId: String!, $name: String!) { deleteKnowledgeCollection(projectId: $projectId, name: $name) }`,
      { projectId, name },
      'deleteKnowledgeCollection',
    ),
  items: (projectId: string, collection: string) =>
    q<KnowledgeItemRow[]>(
      `query ($projectId: String!, $collection: String!) { knowledgeItems(projectId: $projectId, collection: $collection) { id collection title text label updatedAt } }`,
      { projectId, collection },
      'knowledgeItems',
    ).pipe(map((list) => list ?? [])),
  syncItems: (
    projectId: string,
    collection: string,
    items: { title: string; text: string }[],
    prune: boolean,
  ) =>
    q<KnowledgeSyncResult>(
      `mutation ($projectId: String!, $collection: String!, $items: [KnowledgeItemInput!]!, $prune: Boolean) { syncKnowledgeItems(projectId: $projectId, collection: $collection, items: $items, prune: $prune) { added updated removed unchanged } }`,
      { projectId, collection, items, prune },
      'syncKnowledgeItems',
    ),
  search: (
    projectId: string,
    query: string,
    collections: string[],
    limit?: number,
  ) =>
    q<
      {
        id: string;
        collection: string;
        title: string;
        text: string;
        score: number;
      }[]
    >(
      `query ($projectId: String!, $query: String!, $collections: [String!]!, $limit: Int) { searchKnowledge(projectId: $projectId, query: $query, collections: $collections, limit: $limit) { id collection title text score } }`,
      { projectId, query, collections, limit },
      'searchKnowledge',
    ).pipe(map((list) => list ?? [])),
  setAgentKnowledge: (agentId: string, collections: string[]) =>
    q<boolean>(
      `mutation ($agentId: String!, $collections: [String!]!) { setAgentKnowledge(agentId: $agentId, collections: $collections) }`,
      { agentId, collections },
      'setAgentKnowledge',
    ),
  /* ------------------------------------------- plan 67: usage and cost */
  usage: (input: AgentUsageQuery) =>
    q<AgentUsageReport>(
      `query ($projectId: String!, $agentId: String, $subject: String, $tag: String, $groupByTag: String, $days: Int, $from: String, $to: String, $fillDays: Boolean) {
        projectAgentUsage(projectId: $projectId, agentId: $agentId, subject: $subject, tag: $tag, groupByTag: $groupByTag, days: $days, from: $from, to: $to, fillDays: $fillDays) { ${USAGE} } }`,
      { ...input },
      'projectAgentUsage',
    ),
  usageCsv: (input: AgentUsageQuery & { groupBy: string }) =>
    q<string>(
      `query ($projectId: String!, $agentId: String, $subject: String, $tag: String, $days: Int, $from: String, $to: String, $groupBy: String!) {
        projectAgentUsageCsv(projectId: $projectId, agentId: $agentId, subject: $subject, tag: $tag, days: $days, from: $from, to: $to, groupBy: $groupBy) }`,
      {
        projectId: input.projectId,
        agentId: input.agentId,
        subject: input.subject,
        tag: input.tag,
        days: input.days,
        from: input.from,
        to: input.to,
        groupBy: input.groupBy,
      },
      'projectAgentUsageCsv',
    ),
  conversationUsage: (input: {
    projectId: string;
    agentId?: string;
    subject?: string;
    tag?: string;
    from?: string;
    to?: string;
    limit?: number;
    after?: string;
  }) =>
    q<{ items: AgentConversationUsageRow[]; nextCursor?: string | null }>(
      `query ($projectId: String!, $agentId: String, $subject: String, $tag: String, $from: String, $to: String, $limit: Int, $after: String) {
        projectAgentConversationUsage(projectId: $projectId, agentId: $agentId, subject: $subject, tag: $tag, from: $from, to: $to, limit: $limit, after: $after) { items { ${CONVERSATION_USAGE} } nextCursor } }`,
      { ...input },
      'projectAgentConversationUsage',
    ),

  /* ------------------------------------------------ plan 67: budgets */
  budgets: (projectId: string) =>
    q<AgentBudgetRow[]>(
      `query ($projectId: String!) { agentBudgets(projectId: $projectId) { ${BUDGET} } }`,
      { projectId },
      'agentBudgets',
    ).pipe(map((list) => list ?? [])),
  setBudget: (projectId: string, budget: AgentBudgetInput) =>
    q<AgentBudgetRow>(
      `mutation ($projectId: String!, $budget: AgentBudgetInput!) { setAgentBudget(projectId: $projectId, budget: $budget) { ${BUDGET} } }`,
      { projectId, budget },
      'setAgentBudget',
    ),
  deleteBudget: (projectId: string, id: string) =>
    q<boolean>(
      `mutation ($projectId: String!, $id: String!) { deleteAgentBudget(projectId: $projectId, id: $id) }`,
      { projectId, id },
      'deleteAgentBudget',
    ),
  budgetStatus: (
    projectId: string,
    subject?: string,
    tags?: Record<string, string>,
  ) =>
    q<AgentBudgetStatusRow>(
      `query ($projectId: String!, $subject: String, $tags: JSON) { agentBudgetStatus(projectId: $projectId, subject: $subject, tags: $tags) { currency windows { scope target period spent reserved cap remaining } } }`,
      { projectId, subject, tags },
      'agentBudgetStatus',
    ),

  /* ----------------------------------------------- plan 67: webhooks */
  webhooks: (projectId: string) =>
    q<AgentWebhookRow[]>(
      `query ($projectId: String!) { agentWebhooks(projectId: $projectId) { ${WEBHOOK} } }`,
      { projectId },
      'agentWebhooks',
    ).pipe(map((list) => list ?? [])),
  createWebhook: (projectId: string, webhook: AgentWebhookInput) =>
    q<{ secret: string; webhook: AgentWebhookRow }>(
      `mutation ($projectId: String!, $webhook: AgentWebhookInput!) { createAgentWebhook(projectId: $projectId, webhook: $webhook) { secret webhook { ${WEBHOOK} } } }`,
      { projectId, webhook },
      'createAgentWebhook',
    ),
  updateWebhook: (projectId: string, id: string, webhook: AgentWebhookInput) =>
    q<AgentWebhookRow>(
      `mutation ($projectId: String!, $id: String!, $webhook: AgentWebhookInput!) { updateAgentWebhook(projectId: $projectId, id: $id, webhook: $webhook) { ${WEBHOOK} } }`,
      { projectId, id, webhook },
      'updateAgentWebhook',
    ),
  rotateWebhook: (projectId: string, id: string) =>
    q<{ secret: string; webhook: AgentWebhookRow }>(
      `mutation ($projectId: String!, $id: String!) { rotateAgentWebhookSecret(projectId: $projectId, id: $id) { secret webhook { ${WEBHOOK} } } }`,
      { projectId, id },
      'rotateAgentWebhookSecret',
    ),
  deleteWebhook: (projectId: string, id: string) =>
    q<boolean>(
      `mutation ($projectId: String!, $id: String!) { deleteAgentWebhook(projectId: $projectId, id: $id) }`,
      { projectId, id },
      'deleteAgentWebhook',
    ),
  testWebhook: (projectId: string, id: string) =>
    q<AgentWebhookDeliveryRow>(
      `mutation ($projectId: String!, $id: String!) { testAgentWebhook(projectId: $projectId, id: $id) { ${DELIVERY} } }`,
      { projectId, id },
      'testAgentWebhook',
    ),
  webhookDeliveries: (input: {
    projectId: string;
    webhookId?: string;
    limit?: number;
    after?: string;
  }) =>
    q<{ items: AgentWebhookDeliveryRow[]; nextCursor?: string | null }>(
      `query ($projectId: String!, $webhookId: String, $limit: Int, $after: String) { agentWebhookDeliveries(projectId: $projectId, webhookId: $webhookId, limit: $limit, after: $after) { items { ${DELIVERY} } nextCursor } }`,
      { ...input },
      'agentWebhookDeliveries',
    ),
  redeliverWebhook: (projectId: string, deliveryId: string) =>
    q<AgentWebhookDeliveryRow>(
      `mutation ($projectId: String!, $deliveryId: String!) { redeliverAgentWebhook(projectId: $projectId, deliveryId: $deliveryId) { ${DELIVERY} } }`,
      { projectId, deliveryId },
      'redeliverAgentWebhook',
    ),

  /* ------------------------- plan 67: instruction versions + experiments */
  instructionVersions: (agentId: string) =>
    q<AgentInstructionVersionRow[]>(
      `query ($agentId: String!) { projectAgentInstructionVersions(agentId: $agentId) { version instructions note createdBy createdAt current } }`,
      { agentId },
      'projectAgentInstructionVersions',
    ).pipe(map((list) => list ?? [])),
  restoreInstructions: (agentId: string, version: number, note?: string) =>
    q<ProjectAgentWithVersionRow>(
      `mutation ($agentId: String!, $version: Int!, $note: String) { restoreProjectAgentInstructions(agentId: $agentId, version: $version, note: $note) { ${AGENT_VERSION} } }`,
      { agentId, version, note },
      'restoreProjectAgentInstructions',
    ),
  setExperiment: (
    agentId: string,
    active: boolean,
    versionB?: number,
    split?: number,
  ) =>
    q<ProjectAgentWithVersionRow>(
      `mutation ($agentId: String!, $active: Boolean!, $versionB: Int, $split: Int) { setProjectAgentExperiment(agentId: $agentId, active: $active, versionB: $versionB, split: $split) { ${AGENT_VERSION} } }`,
      { agentId, active, versionB, split },
      'setProjectAgentExperiment',
    ),
  experiment: (agentId: string, days?: number) =>
    q<AgentExperimentResultRow>(
      `query ($agentId: String!, $days: Int) { projectAgentExperiment(agentId: $agentId, days: $days) { active versionA versionB split startedAt
        arms { version conversations answers totalTokens costAmount listCostAmount costPerAnswer feedback { ${FEEDBACK} } } } }`,
      { agentId, days },
      'projectAgentExperiment',
    ),
};
