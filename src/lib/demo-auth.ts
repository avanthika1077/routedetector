import crypto from 'node:crypto';

const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');

function getSigningSecret(): string {
  const configured = process.env['SESSION_SECRET'];
  return configured && configured.length >= 16 ? configured : EPHEMERAL_SECRET;
}

export const DEMO_USER_UID = 'demo-traveler-corridorai';
export const DEMO_USER_EMAIL = 'maya.lin@corridorai.example';
export const DEMO_USER_NAME = 'Maya Lin';

export interface DemoTokenPayload {
  uid: string;
  email: string;
  name: string;
  exp: number;
  kind: 'demo';
}

export function createDemoToken(): string {
  const payload: DemoTokenPayload = {
    uid: DEMO_USER_UID,
    email: DEMO_USER_EMAIL,
    name: DEMO_USER_NAME,
    exp: Date.now() + 1000 * 60 * 60 * 24,
    kind: 'demo',
  };
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(body)
    .digest('base64url');
  return `demo.${body}.${sig}`;
}

export function verifyDemoToken(token: string): DemoTokenPayload | null {
  if (!token.startsWith('demo.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, body, sig] = parts;
  const expected = crypto
    .createHmac('sha256', getSigningSecret())
    .update(body)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as DemoTokenPayload;
    if (parsed.kind !== 'demo' || parsed.uid !== DEMO_USER_UID) return null;
    if (typeof parsed.exp !== 'number' || parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}
