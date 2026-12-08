## 2026-12-08 - dedicated-platform-cluster: cluster:autoscale --any-available-type / --no-any-available-type

**Feature:** dedicated-platform-cluster · **Type:** feat

- **New flags:** `--any-available-type` / `--no-any-available-type` set the policy field `anyAvailableType`.
  - On: when none of `--serverTypes` can be provisioned, use the cheapest in-stock type of the same architecture that is at least as big.
  - Off (the platform default): wait for one of the chosen types.
- The autoscale fragment and `ClusterAutoscalePolicy` read the field; the summary table shows it.
- **Test:** `npx jest test/cluster` (58 pass).
- **Debug:** "Cannot query field anyAvailableType" = a cluster-provisioner older than 2026-12-08.
- **Verification:** the field is live on the API (projectClusters autoscale).
