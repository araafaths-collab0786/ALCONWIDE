import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';

// Use env secret when configured; otherwise generate an ephemeral per-process CSPRNG key.
const JWT_SECRET = process.env['JWT_SECRET'] || crypto.randomBytes(32).toString('hex');
const TOKEN_TTL = '7d';

export interface SessionJwtPayload {
  sub: number;
  email: string;
  role: 'student' | 'alumni';
  collegeId: number;
  typ: 'session';
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const keyBuf = Buffer.from(keyHex, 'hex');
    if (derived.length !== keyBuf.length) return false;
    return crypto.timingSafeEqual(derived, keyBuf);
  } catch {
    return false;
  }
}

export function signSessionToken(payload: Omit<SessionJwtPayload, 'typ'>): string {
  return jwt.sign({ ...payload, typ: 'session' }, JWT_SECRET, {
    expiresIn: TOKEN_TTL,
  });
}

export function verifySessionToken(token: string): SessionJwtPayload | null {
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    if (
      typeof decoded === 'object' &&
      decoded !== null &&
      decoded['typ'] === 'session' &&
      typeof decoded['sub'] === 'number' &&
      typeof decoded['email'] === 'string' &&
      (decoded['role'] === 'student' || decoded['role'] === 'alumni') &&
      typeof decoded['collegeId'] === 'number'
    ) {
      return {
        sub: decoded['sub'],
        email: decoded['email'],
        role: decoded['role'],
        collegeId: decoded['collegeId'],
        typ: 'session',
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function generateMeetingRoomId(): string {
  return `AlconWide-${crypto.randomBytes(10).toString('hex')}`;
}

export function isValidHttpUrl(value: string | null | undefined): boolean {
  if (!value) return true;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function normalizeDomain(email: string): string {
  const atIndex = email.lastIndexOf('@');
  if (atIndex === -1) return '';
  return email.slice(atIndex + 1).trim().toLowerCase();
}
