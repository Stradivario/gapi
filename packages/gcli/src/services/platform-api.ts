import { map } from 'rxjs/operators';

import { GraphqlClienAPI } from './gql-client';

/**
 * Project API keys (CI/CD tokens) and the billing API (graphql-server plan
 * 68, contract V1 + V4) for `gcli token:*` and `gcli project:bill|cost|
 * invoices`.
 */

export interface ApiTokenRow {
  id: string;
  name?: string | null;
  /** the key / token - only in the createToken answer, shown once */
  token?: string | null;
  type?: string | null;
  /** 'api' = an lfk_ API key; empty = a JWT CI token (before plan 68) */
  kind?: string | null;
  keyPrefix?: string | null;
  scopes?: string[] | null;
  lambdas?: string[] | null;
  agents?: string[] | null;
  /** created before scopes: the old fixed rights */
  legacy?: boolean | null;
  blacklisted?: boolean | null;
  createdAt?: string | null;
  revokedAt?: string | null;
  pausedAt?: string | null;
}

export interface TokenScopeRow {
  id: string;
  group?: string | null;
  label?: string | null;
  description?: string | null;
  cli?: string[] | null;
  sensitive?: boolean | null;
}

export interface BillRow {
  product?: string | null;
  name?: string | null;
  quantity?: number | null;
  unit?: string | null;
  unitPrice?: number | null;
  amount?: number | null;
}

export interface BillSection {
  kind: string;
  amount?: number | null;
  rows?: BillRow[] | null;
}

export interface ProjectBill {
  currency?: string | null;
  periodStart?: string | null;
  periodEnd?: string | null;
  plan?: {
    tierKey?: string | null;
    name?: string | null;
    monthlyFee?: number | null;
    addons?:
      | { key?: string | null; name?: string | null; amount?: number | null }[]
      | null;
  } | null;
  sections?: BillSection[] | null;
  included?:
    | {
        resource: string;
        included?: number | null;
        used?: number | null;
        unit?: string | null;
      }[]
    | null;
  markupAmount?: number | null;
  creditsAmount?: number | null;
  taxAmount?: number | null;
  monthToDate?: number | null;
  forecast?: number | null;
  spendLimit?: number | null;
  usedPercent?: number | null;
  paused?: boolean | null;
}

export interface CostDay {
  date: string;
  total?: number | null;
  sections?: { kind: string; amount?: number | null }[] | null;
}

export interface CostMonth {
  month: string;
  total?: number | null;
  sections?: { kind: string; amount?: number | null }[] | null;
  invoiceStatus?: string | null;
}

export interface InvoiceRow {
  id: string;
  number?: string | null;
  periodStart?: string | null;
  periodEnd?: string | null;
  status?: string | null;
  total?: number | null;
  currency?: string | null;
  pdfUrl?: string | null;
  issuedAt?: string | null;
  paidAt?: string | null;
}

export interface InvoicePage {
  items: InvoiceRow[];
  nextCursor?: string | null;
}

const TOKEN =
  'id name type kind keyPrefix scopes lambdas agents legacy blacklisted createdAt revokedAt pausedAt';
const SECTIONS = 'sections { kind amount }';
const BILL = `currency periodStart periodEnd
  plan { tierKey name monthlyFee addons { key name amount } }
  sections { kind amount rows { product name quantity unit unitPrice amount } }
  included { resource included used unit }
  markupAmount creditsAmount taxAmount monthToDate forecast spendLimit usedPercent paused`;
const INVOICE =
  'id number periodStart periodEnd status total currency pdfUrl issuedAt paidAt';

/**
 * Arguments written inline as GraphQL literals, only the ones given: the
 * billing operations have optional arguments whose nullability the gcli
 * cannot know (`String` vs `String!`), and a literal fits both - a declared
 * variable of the wrong nullability fails validation. JSON string / number /
 * boolean syntax is valid GraphQL literal syntax.
 */
export const inlineArgs = (args: Record<string, unknown>) =>
  Object.entries(args)
    .filter(([, v]) => v !== undefined && v !== null)
    .map(([k, v]) => `${k}: ${JSON.stringify(v)}`)
    .join(', ');

const q = <T>(
  query: string,
  variables: Record<string, unknown>,
  field: string,
) =>
  GraphqlClienAPI.query<Record<string, T>>({ query, variables }).pipe(
    map((res) => res[field]),
  );

export const TokensApi = {
  list: (projectId: string) =>
    q<ApiTokenRow[]>(
      `query ($projectId: String!) { listTokens(projectId: $projectId) { ${TOKEN} } }`,
      { projectId },
      'listTokens',
    ).pipe(map((list) => list ?? [])),
  create: (input: {
    projectId: string;
    name: string;
    scopes: string[];
    lambdas?: string[];
    agents?: string[];
  }) =>
    q<ApiTokenRow>(
      `mutation ($projectId: String!, $name: String!, $scopes: [String!], $lambdas: [String!]${input.agents?.length ? ', $agents: [String!]' : ''}) {
        createToken(projectId: $projectId, name: $name, scopes: $scopes, lambdas: $lambdas${input.agents?.length ? ', agents: $agents' : ''}) { ${TOKEN} token } }`,
      {
        projectId: input.projectId,
        name: input.name,
        scopes: input.scopes,
        lambdas: input.lambdas ?? [],
        ...(input.agents?.length ? { agents: input.agents } : {}),
      },
      'createToken',
    ),
  /** plan 68: change a key's name / rights in place - same key */
  update: (input: {
    projectId: string;
    id: string;
    name?: string;
    scopes?: string[];
    lambdas?: string[];
    agents?: string[];
  }) =>
    q<ApiTokenRow>(
      `mutation ($id: String!, $projectId: String!, $name: String, $scopes: [String!], $lambdas: [String!], $agents: [String!]) {
        updateToken(id: $id, projectId: $projectId, name: $name, scopes: $scopes, lambdas: $lambdas, agents: $agents) { ${TOKEN} } }`,
      input,
      'updateToken',
    ),
  revoke: (projectId: string, id: string) =>
    q<ApiTokenRow>(
      `mutation ($id: String!, $projectId: String!) { revokeToken(id: $id, projectId: $projectId) { ${TOKEN} } }`,
      { id, projectId },
      'revokeToken',
    ),
  scopes: () =>
    q<TokenScopeRow[]>(
      'query { ciTokenScopes { id group label description cli sensitive } }',
      {},
      'ciTokenScopes',
    ).pipe(map((list) => list ?? [])),
};

export const BillingApi = {
  bill: (projectId: string, month?: string) =>
    q<ProjectBill>(
      `query { projectBill(${inlineArgs({ projectId, month })}) { ${BILL} } }`,
      {},
      'projectBill',
    ),
  daily: (input: {
    projectId: string;
    from?: string;
    to?: string;
    fillDays?: boolean;
  }) =>
    q<CostDay[]>(
      `query { projectCostDaily(${inlineArgs(input)}) { date total ${SECTIONS} } }`,
      {},
      'projectCostDaily',
    ).pipe(map((list) => list ?? [])),
  monthly: (input: { projectId: string; months?: number }) =>
    q<CostMonth[]>(
      `query { projectCostMonthly(${inlineArgs(input)}) { month total invoiceStatus ${SECTIONS} } }`,
      {},
      'projectCostMonthly',
    ).pipe(map((list) => list ?? [])),
  csv: (input: {
    projectId: string;
    groupBy: string;
    from?: string;
    to?: string;
  }) =>
    q<string>(
      `query { projectBillCsv(${inlineArgs(input)}) }`,
      {},
      'projectBillCsv',
    ),
  invoices: (input: { projectId: string; limit?: number; after?: string }) =>
    q<InvoicePage>(
      `query { projectInvoices(${inlineArgs(input)}) { items { ${INVOICE} } nextCursor } }`,
      {},
      'projectInvoices',
    ).pipe(map((page) => page ?? { items: [], nextCursor: null })),
};
