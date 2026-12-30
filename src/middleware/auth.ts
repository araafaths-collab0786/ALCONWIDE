import type { Request, Response, NextFunction } from 'express';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { verifySessionToken } from '../lib/auth-utils.ts';
import { db } from '../db/index.ts';
import { colleges, users } from '../db/schema.ts';

export interface AuthenticatedUser {
  id: number;
  uid: string | null;
  email: string;
  fullName: string;
  role: 'student' | 'alumni';
  collegeId: number;
  collegeName: string;
  department: string;
  graduationYear: number;
  avatarUrl: string | null;
  collegeEmailVerified: boolean;
}

export interface AuthRequest extends Request {
  authUser?: AuthenticatedUser;
  firebaseIdentity?: { uid: string; email: string; name?: string; picture?: string };
}

export const SESSION_COOKIE_NAME = 'alcon_session';

export function extractTokenFromRequest(req: Request): {
  token: string | null;
  source: 'header' | 'cookie' | null;
} {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    if (token) return { token, source: 'header' };
  }
  const cookies = (req as Request & { cookies?: Record<string, string> }).cookies;
  const cookieToken = cookies?.[SESSION_COOKIE_NAME];
  if (cookieToken && typeof cookieToken === 'string') {
    return { token: cookieToken, source: 'cookie' };
  }
  return { token: null, source: null };
}

export function verifyCsrfForCookieMutation(req: Request): boolean {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;
  if (req.headers['x-requested-with'] === 'AlconWide') return true;
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] as string | undefined) || req.headers.host;
  if (!origin || !host) return false;
  try {
    const originHost = new URL(origin).host;
    return originHost === host;
  } catch {
    return false;
  }
}

export async function loadUserById(userId: number): Promise<AuthenticatedUser | null> {
  try {
    const rows = await db
      .select({
        id: users.id,
        uid: users.uid,
        email: users.email,
        fullName: users.fullName,
        role: users.role,
        collegeId: users.collegeId,
        collegeName: colleges.name,
        department: users.department,
        graduationYear: users.graduationYear,
        avatarUrl: users.avatarUrl,
        collegeEmailVerified: users.collegeEmailVerified,
      })
      .from(users)
      .innerJoin(colleges, eq(users.collegeId, colleges.id))
      .where(eq(users.id, userId))
      .limit(1);

    const row = rows[0];
    if (!row) return null;
    if (row.role !== 'student' && row.role !== 'alumni') return null;
    return {
      ...row,
      role: row.role,
    };
  } catch (error) {
    console.error('Failed to load user by ID:', error);
    return null;
  }
}

export async function loadUserByFirebaseUid(uid: string): Promise<AuthenticatedUser | null> {
  try {
    const rows = await db
      .select({
        id: users.id,
        uid: users.uid,
        email: users.email,
        fullName: users.fullName,
        role: users.role,
        collegeId: users.collegeId,
        collegeName: colleges.name,
        department: users.department,
        graduationYear: users.graduationYear,
        avatarUrl: users.avatarUrl,
        collegeEmailVerified: users.collegeEmailVerified,
      })
      .from(users)
      .innerJoin(colleges, eq(users.collegeId, colleges.id))
      .where(eq(users.uid, uid))
      .limit(1);

    const row = rows[0];
    if (!row) return null;
    if (row.role !== 'student' && row.role !== 'alumni') return null;
    return {
      ...row,
      role: row.role,
    };
  } catch (error) {
    console.error('Failed to load user by Firebase UID:', error);
    return null;
  }
}

export async function resolveTokenToIdentity(token: string): Promise<{
  user: AuthenticatedUser | null;
  firebaseIdentity?: { uid: string; email: string; name?: string; picture?: string };
}> {
  const jwtPayload = verifySessionToken(token);
  if (jwtPayload) {
    const user = await loadUserById(jwtPayload.sub);
    return { user };
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const user = await loadUserByFirebaseUid(decoded.uid);
    return {
      user,
      firebaseIdentity: {
        uid: decoded.uid,
        email: decoded.email ?? '',
        name: typeof decoded.name === 'string' ? decoded.name : undefined,
        picture: typeof decoded.picture === 'string' ? decoded.picture : undefined,
      },
    };
  } catch {
    return { user: null };
  }
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const { token, source } = extractTokenFromRequest(req);
  if (!token) {
    res.status(401).json({ error: 'Please sign in to continue.' });
    return;
  }
  if (source === 'cookie' && !verifyCsrfForCookieMutation(req)) {
    res.status(403).json({ error: 'Invalid request origin.' });
    return;
  }

  const resolved = await resolveTokenToIdentity(token);
  if (!resolved.user) {
    res.status(401).json({ error: 'Session expired or profile incomplete. Please sign in again.' });
    return;
  }

  req.authUser = resolved.user;
  req.firebaseIdentity = resolved.firebaseIdentity;
  next();
};

export const requireRole = (role: 'student' | 'alumni') => {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Please sign in to continue.' });
      return;
    }
    if (req.authUser.role !== role) {
      res.status(403).json({
        error: `This action is restricted to ${role} accounts.`,
      });
      return;
    }
    next();
  };
};
