import { map } from 'rxjs/operators';

import type { AppManifest } from '~/commands/marketplace/manifest';

import { GraphqlClienAPI } from './gql-client';

/** What was said about a version: by Lambforge or by who publishes it. */
export interface ReleaseNote {
  at: string;
  name?: string | null;
  side: string;
  text: string;
  /** the state it was decided with; null = only said */
  decision?: string | null;
}

/** A version of an app a project gave to the marketplace
    (graphql-server-lambdas, feature marketplace-apps). */
export interface AppRelease {
  id: string;
  app: string;
  name: string;
  version: string;
  /** waiting, changes-asked, approved, rejected, replaced */
  state: string;
  /** listed, withdrawn, stopped */
  appState: string;
  appReason?: string | null;
  trialProjectId?: string | null;
  createdAt?: string | null;
  decidedAt?: string | null;
  /** the oldest first */
  notes: ReleaseNote[];
}

const FIELDS = `id app name version state appState appReason trialProjectId createdAt decidedAt
  notes { at name side text decision }`;

export class MarketplaceApi {
  static propose(
    projectId: string,
    manifest: AppManifest,
    trialProjectId: string,
  ) {
    return GraphqlClienAPI.query<{ proposeMarketplaceApp: AppRelease }>({
      query: `mutation proposeMarketplaceApp($projectId: String!, $manifest: JSONObject!, $trialProjectId: String) {
        proposeMarketplaceApp(projectId: $projectId, manifest: $manifest, trialProjectId: $trialProjectId) { ${FIELDS} }
      }`,
      variables: { projectId, manifest, trialProjectId },
    }).pipe(map((res) => res.proposeMarketplaceApp));
  }

  /** The newest first. */
  static releases(projectId: string) {
    return GraphqlClienAPI.query<{ marketplaceAppReleases: AppRelease[] }>({
      query: `query marketplaceAppReleases($projectId: String!) {
        marketplaceAppReleases(projectId: $projectId) { ${FIELDS} }
      }`,
      variables: { projectId },
    }).pipe(map((res) => res.marketplaceAppReleases ?? []));
  }
}
