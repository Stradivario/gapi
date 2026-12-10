# Environments (gcli)

`environment:create|update|delete|list` manage a project's runtime environments (`env.yaml`, or the
`environment` block of `lambforge.yaml`). Cluster targeting: `--clusterId` / `--clusterName`.

- `environment:delete --name <env>` deletes exactly that environment; without `--name` the spec names it.
  Deleting an environment that functions still use is refused unless `--force` - and re-creating one gives it a
  new id, which freezes newdeploy functions on runtimes older than the fork fix of 2026-12-10. Don't force it.
