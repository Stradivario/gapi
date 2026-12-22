import {
  existsSync,
  mkdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { lastValueFrom, Observable } from 'rxjs';

/* Never the real ~/.graphql-server: these tests write and delete there. */
jest.mock('os', () => {
  const os = jest.requireActual('os');
  const { mkdtempSync } = jest.requireActual('fs');
  const home = mkdtempSync(`${os.tmpdir()}/gcli-session-`);
  return { ...os, homedir: () => home };
});

import { loginWithToken$ } from '~/commands/auth/login';
import { session$ } from '~/services/session';
import { mainDirectory } from '~/types';

if (!mainDirectory.startsWith(tmpdir())) {
  throw new Error('these tests need a home of their own');
}
const at = (name: string) => join(mainDirectory, name);

const fetchMock = jest.fn();
global.fetch = fetchMock as never;

const run = <T>(o$: Observable<T>) => lastValueFrom(o$);
const reply = (status: number, body: unknown) => ({
  status,
  json: async () => body,
});
const tokens = (n: number, expires_in = 900) =>
  reply(200, { access_token: `a${n}`, refresh_token: `r${n}`, expires_in });
const saved = () => JSON.parse(readFileSync(at('session.json'), 'utf-8'));
const sent = (call: number) =>
  Object.fromEntries(fetchMock.mock.calls[call][1].body);
const login = (over = {}) =>
  loginWithToken$({ token: 'lfgo_x', silent: true, ...over });

describe('the sign-in of this machine', () => {
  beforeEach(() => fetchMock.mockReset());

  it('a ticket becomes one file only its owner reads; old files go', async () => {
    mkdirSync(at(''), { recursive: true });
    fetchMock
      .mockResolvedValueOnce(tokens(1))
      .mockResolvedValueOnce(reply(200, { data: { me: { id: '1' } } }));
    writeFileSync(at('refresh'), 'old');
    writeFileSync(at('url'), 'https://old.example.com');
    await run(login());
    expect(fetchMock.mock.calls[0][0]).toBe('https://auth.lambforge.com/token');
    expect(sent(0)).toEqual({
      client_id: 'lambforge',
      grant_type: 'urn:lambforge:params:oauth:grant-type:ticket',
      ticket: 'lfgo_x',
    });
    expect(saved()).toMatchObject({
      token: 'a1',
      refresh: 'r1',
      url: 'https://api.lambforge.com',
      uploadUrl: 'https://api.lambforge.com/upload-lambda',
    });
    expect(statSync(at('session.json')).mode & 0o777).toBe(0o600);
    expect(existsSync(at('refresh'))).toBe(false);
    expect(existsSync(at('url'))).toBe(false);
    // the first request is made with it
    expect(fetchMock.mock.calls[1][1].headers.authorization).toBe('a1');
  });

  it('is renewed before it ends, and the new refresh token is kept', async () => {
    expect((await run(session$())).token).toBe('a1');
    expect(fetchMock).not.toHaveBeenCalled();
    fetchMock.mockResolvedValueOnce(tokens(2, 200));
    expect((await run(session$(true))).token).toBe('a2');
    expect(sent(0)).toMatchObject({
      grant_type: 'refresh_token',
      refresh_token: 'r1',
    });
    // 200 seconds left: too little to start with
    fetchMock.mockResolvedValueOnce(tokens(3));
    expect((await run(session$())).token).toBe('a3');
    expect(sent(1).refresh_token).toBe('r2');
    expect(saved()).toMatchObject({
      refresh: 'r3',
      url: 'https://api.lambforge.com',
    });
  });

  it('a login made while a renewal waits is not overwritten by it', async () => {
    const mine = saved();
    const other = { ...mine, refresh: 'other', token: 'b1', url: 'https://b' };
    fetchMock.mockImplementationOnce(async () => {
      writeFileSync(at('session.json'), JSON.stringify(other));
      return tokens(9);
    });
    expect(await run(session$(true))).toEqual(other);
    expect(saved()).toEqual(other);
    writeFileSync(at('session.json'), JSON.stringify(mine));
  });

  it('a ticket goes only over https', async () => {
    await expect(
      run(login({ issuer: 'http://auth.example.com' })),
    ).rejects.toThrow('not https');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('a lost answer is asked for again at once, a refusal is not', async () => {
    fetchMock
      .mockRejectedValueOnce(new Error('ECONNRESET'))
      .mockResolvedValueOnce(tokens(4));
    expect((await run(session$(true))).token).toBe('a4');
    fetchMock.mockReset();
    fetchMock.mockResolvedValue(reply(400, { error: 'invalid_grant' }));
    await expect(run(session$(true))).rejects.toThrow('sign-in has ended');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('a ticket that does not work leaves the old sign-in', async () => {
    fetchMock.mockResolvedValue(reply(400, { error: 'invalid_grant' }));
    await expect(run(login())).rejects.toThrow('too old');
    expect(saved().token).toBe('a4');
  });

  it('an API key is kept as it is and never renewed', async () => {
    await run(login({ ci: true, token: 'lfk_1' }));
    expect(saved()).toEqual({
      token: 'lfk_1',
      url: 'https://api.lambforge.com',
      uploadUrl: 'https://api.lambforge.com/upload-lambda',
    });
    expect((await run(session$(true))).token).toBe('lfk_1');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('nobody signed in: says what to do', async () => {
    writeFileSync(at('session.json'), '');
    await expect(run(session$())).rejects.toThrow('gcli login');
  });
});
