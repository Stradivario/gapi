## 2027-01-02 - environments: environment:update works beside a lambforge.yaml that describes an app

**Feature:** environments · **Type:** fix

- Run in a folder whose `lambforge.yaml` has no `environment`, `environment:create` and
  `environment:update` sent its other parts too, and since `marketplace:` the API refused
  that. `environmentPayload` leaves out every top-level part of the schema.
- **Test:** `npx jest --coverage=false test/environment-payload`.
- **Debug:** `Field "marketplace" is not defined by type FissionEnvironmentInputType`:
  gcli below 1.9.8.
- **Verification:** the spec; found while deploying Meet.
