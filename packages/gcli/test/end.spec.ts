import { ExitCodeError, lazy, ReportedError } from '~/helpers';
import { Logger } from '~/services/log';

/** Feature cli-output: how a command ends, and with which exit code. */
describe('the end of a command', () => {
  const before = process.exitCode;
  let exit: jest.SpyInstance;

  beforeEach(() => {
    jest.useFakeTimers();
    process.exitCode = undefined;
    exit = jest.spyOn(process, 'exit').mockImplementation(() => null as never);
    jest.spyOn(Logger, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
    jest.restoreAllMocks();
    process.exitCode = before;
  });

  const run = (action: () => Promise<unknown>) =>
    lazy(() => Promise.resolve(action))();

  it('is left to node, not forced', async () => {
    await run(() => Promise.resolve());
    expect(exit).not.toHaveBeenCalled();
    expect(process.exitCode).toBeUndefined();
  });

  it('is forced after a second when something stays open', async () => {
    await run(() => Promise.resolve());
    jest.advanceTimersByTime(1_000);
    expect(exit).toHaveBeenCalledWith();
  });

  it('keeps the exit code the command has set (validate, plan)', async () => {
    await run(() => {
      process.exitCode = 2;
      return Promise.resolve();
    });
    expect(process.exitCode).toBe(2);
  });

  it.each([
    [new Error('x'), 1, 1],
    [new ExitCodeError(3), 3, 1],
    [new ReportedError('x'), 1, 0],
  ])('%p ends with code %d', async (error, code, logged) => {
    await run(() => Promise.reject(error));
    expect(process.exitCode).toBe(code);
    expect(Logger.error).toHaveBeenCalledTimes(logged);
  });
});
