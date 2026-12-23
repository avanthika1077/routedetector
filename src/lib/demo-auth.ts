import crypto from 'node:crypto';

const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');

function getSigningSecret(): string {
  const configured = process.env['SESSION_SECRET'];
  return configured && configured.length >= 16 ? configured : EPHEMERAL_SECRET;
}

export const DEMO_USER_UID = 'demo-traveler-corridorai';
export const DEMO_USER_EMAIL = 'maya.lin@corridorai.example';
export const DEMO_USER_NAME = 'Maya Lin';

export interface SessionTokenPayload {
  uid: string;
  email: string;
  name: string;
  exp: number;
  kind: 'demo' | 'email';
}

export type DemoTokenPayload = SessionTokenPayload;

function signPayload(prefix: 'demo' | 'sess', payload: SessionTokenPayload): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(`${prefix}.${body}`)
    .digest('base64url');
  return `${prefix}.${body}.${sig}`;
}

export function createDemoToken(): string {
  return signPayload('demo', {
    uid: DEMO_USER_UID,
    email: DEMO_USER_EMAIL,
    name: DEMO_USER_NAME,
    exp: Date.now() + 1000 * 60 * 60 * 24,
    kind: 'demo',
  });
}

export function createEmailSessionToken(uid: string, email: string, name: string): string {
  return signPayload('sess', {
    uid,
    email,
    name,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7,
    kind: 'email',
  });
}

export function verifySignedSessionToken(token: string): SessionTokenPayload | null {
  const prefix = token.startsWith('demo.') ? 'demo' : token.startsWith('sess.') ? 'sess' : null;
  if (!prefix) return null;

  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, body, sig] = parts;
  const expected = crypto
    .createHmac('sha256', getSigningSecret())
    .update(`${prefix}.${body}`)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as SessionTokenPayload;
    if (typeof parsed.exp !== 'number' || parsed.exp < Date.now()) return null;
    if (prefix === 'demo' && (parsed.kind !== 'demo' || parsed.uid !== DEMO_USER_UID)) return null;
    if (prefix === 'sess' && (parsed.kind !== 'email' || !parsed.uid || !parsed.email)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export const verifyDemoToken = verifySignedSessionToken;

export function hashPassword(password: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16).toString('hex');
    crypto.scrypt(password, salt, 64, (err, derived) => {
      if (err) return reject(err);
      resolve(`${salt}:${derived.toString('hex')}`);
    });
  });
}

export function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  return new Promise((resolve) => {
    const parts = storedHash.split(':');
    if (parts.length !== 2) return resolve(false);
    const [salt, hexKey] = parts;
    if (!salt || !hexKey) return resolve(false);
    crypto.scrypt(password, salt, 64, (err, derived) => {
      if (err) return resolve(false);
      const storedBuf = Buffer.from(hexKey, 'hex');
      if (storedBuf.length !== derived.length) return resolve(false);
      resolve(crypto.timingSafeEqual(storedBuf, derived));
    });
  });
}
