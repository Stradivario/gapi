## 2026-12-08 - dedicated-platform-cluster: cluster:autoscale --other-locations / --no-other-locations

**Feature:** dedicated-platform-cluster · **Type:** feat

- **New flags:** `--other-locations` / `--no-other-locations` set the policy field `otherLocations`.
  - On: a server type out of stock in the cluster location is created in another location of the same network zone (fsn1 / nbg1 / hel1).
  - Off (the platform default): workers only in the cluster location.
- The autoscale fragment and `ClusterAutoscalePolicy` read the field; the summary table shows it.
- **Test:** `npx jest test/cluster`.
- **Debug:** "Cannot query field otherLocations" = a cluster-provisioner older than 2026-12-09.
- **Verification:** tsc clean; the field is live on the API after the provisioner deploy.
