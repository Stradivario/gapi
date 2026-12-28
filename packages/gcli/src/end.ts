/** What a finished command left open may hold it no longer than this. */
const GRACE_MS = 1_000;

/**
 * The end of a command: node finishes what is still being closed or printed
 * and leaves by itself. Never `process.exit` right after a request: Node 24
 * on Windows aborts in the middle of it (`UV_HANDLE_CLOSING`), and a pipe
 * loses the end of a long output.
 *
 * Without `code` the one a command has set (`process.exitCode`) stays.
 */
export const endCommand = (code?: number): void => {
  if (code !== undefined) process.exitCode = code;
  // a node timer: it must not hold the process itself (an rxjs one does)
  setTimeout(() => process.exit(), GRACE_MS).unref();
};
