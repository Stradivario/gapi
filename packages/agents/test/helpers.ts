import { generateKeyPairSync, sign } from 'node:crypto';

export const PROJECT = 'p1';
export const JWKS_URL = 'https://keys.test/agents/jwks.json';

const { privateKey, publicKey } = generateKeyPairSync('ec', {
  namedCurve: 'P-256',
});
export const JWK = {
  ...publicKey.export({ format: 'jwk' }),
  kid: 'k1',
  use: 'sig',
};

const b64 = (o: unknown) =>
  Buffer.from(JSON.stringify(o)).toString('base64url');

export function assertion(overrides: Record<string, unknown> = {}, kid = 'k1') {
  const now = Math.floor(Date.now() / 1000);
  const header = b64({ alg: 'ES256', typ: 'JWT', kid });
  const payload = b64({
    iss: 'lambforge',
    typ: 'agent-assertion',
    sub: 'user-1',
    pid: PROJECT,
    aud: 'https://mcp.test',
    agent: { id: 'a1', name: 'Accountant' },
    conversation: 'c1',
    anonymous: false,
    claims: { email: 'u@test' },
    iat: now,
    exp: now + 300,
    ...overrides,
  });
  const signature = sign('sha256', Buffer.from(`${header}.${payload}`), {
    key: privateKey,
    dsaEncoding: 'ieee-p1363',
  }).toString('base64url');
  return `Bearer ${header}.${payload}.${signature}`;
}

/** The JWKS answer for verifyAgentAssertion (global fetch). */
export function stubJwks() {
  const fetchMock = jest.fn(async () => ({
    status: 200,
    json: async () => ({ keys: [JWK] }),
  }));
  (globalThis as any).fetch = fetchMock;
  return fetchMock;
}
