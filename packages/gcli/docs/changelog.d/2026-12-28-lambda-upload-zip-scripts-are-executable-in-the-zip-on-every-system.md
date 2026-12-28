## 2026-12-28 - lambda-upload-zip: scripts are executable in the zip on every system

**Feature:** lambda-upload-zip · **Type:** fix

- Every `*.sh` and the spec's `script` go into the zip as 0755 whatever the disk says (`archive-globs.ts`); the shell `chmod +x` in `package.ts` is gone, because it does nothing on Windows and the build ended with `Permission denied`. A missing `script` stops the command before the upload
- **Test:** `npx jest --coverage=false test/archive-globs.spec.ts` (files with mode 0644, a `.\\make` script path)
- **Debug:** `unzip -Z .gcache/<name>.zip` shows the modes that were sent
- **Verification:** gcli suite: all pass (3 workers), tsc and eslint clean. Not run on Windows.
