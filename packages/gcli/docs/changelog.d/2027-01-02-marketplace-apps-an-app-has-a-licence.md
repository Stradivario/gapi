## 2027-01-02 - marketplace-apps: an app has a licence

**Feature:** marketplace-apps · **Type:** feat

- `marketplace:` needs `license`: `version` (the day it was written, in quotes) and `text`. A person accepts it when the app is installed, and again when its day changes
- `marketplace:check` says it before anything is sent; the schema completes it in the editor
- **Test:** `npx jest --coverage=false test/marketplace.spec.ts`
- **Debug:** "the day it was written and its text" with both there = the day is not in quotes, so YAML makes a date of it
- **Verification:** the suite of gcli, types and lint
