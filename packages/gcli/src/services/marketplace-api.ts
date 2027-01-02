import { map } from 'rxjs/operators';

import type { AppManifest } from '~/commands/marketplace/manifest';

import { GraphqlClienAPI } from './gql-client';

/** A version of an app a project gave to the marketplace
    (graphql-server-lambdas, feature marketplace-apps). */
export interface AppRelease {
  id: string;
  app: string;
  name: string;
  version: string;
  approved: boolean;
  waiting: boolean;
  trialProjectId?: string | null;
  createdAt?: string | null;
}

const FIELDS = 'id app name version approved waiting trialProjectId createdAt';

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
