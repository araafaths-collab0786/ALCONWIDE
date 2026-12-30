import 'dotenv/config';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import cookieParser from 'cookie-parser';
import { Server as SocketIOServer } from 'socket.io';
import { and, asc, desc, eq, inArray, ne, sql } from 'drizzle-orm';
import { db } from './src/db/index.ts';
import {
  alumniProfiles,
  alumniSkills,
  appointmentRequests,
  availabilitySlots,
  careerMilestones,
  colleges,
  confirmedAppointments,
  contactMessages,
  messages,
  notifications,
  privateConversations,
  skills,
  studentProfiles,
  users,
} from './src/db/schema.ts';
import {
  generateMeetingRoomId,
  hashPassword,
  isValidHttpUrl,
  normalizeDomain,
  signSessionToken,
  verifyPassword,
} from './src/lib/auth-utils.ts';
import {
  contactSchema,
  createAppointmentRequestSchema,
  createSlotsSchema,
  googleOnboardingSchema,
  loginSchema,
  registerCollegeSchema,
  registerSchema,
  rescheduleRequestSchema,
  sendMessageSchema,
  studentProfileUpdateSchema,
  alumniProfileUpdateSchema,
  updateSlotSchema,
} from './src/lib/validation.ts';
import {
  type AuthRequest,
  SESSION_COOKIE_NAME,
  extractTokenFromRequest,
  loadUserById,
  requireAuth,
  requireRole,
  resolveTokenToIdentity,
  verifyCsrfForCookieMutation,
} from './src/middleware/auth.ts';
import { adminAuth } from './src/lib/firebase-admin.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env['PORT']) || 3000;
const isProd = process.env['NODE_ENV'] === 'production';

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());

const extraAllowedOrigins = (process.env['ALLOWED_ORIGINS'] || '')
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);

const allowedOrigins = new Set(
  [
    process.env['APP_URL']?.replace(/\/+$/, ''),
    process.env['FRONTEND_URL']?.replace(/\/+$/, ''),
    ...extraAllowedOrigins,
    'http://localhost:3000',
    'http://127.0.0.1:3000',
  ].filter((v): v is string => Boolean(v)),
);

function isAllowedOrigin(
  origin: string | undefined,
  headers: http.IncomingHttpHeaders,
): boolean {
  if (!origin) return true;
  const normalized = origin.replace(/\/+$/, '');
  if (allowedOrigins.has(normalized)) return true;
  if (/^https:\/\/alconwide(-[a-z0-9-]+)?\.vercel\.app$/i.test(normalized)) return true;
  const host = (headers['x-forwarded-host'] as string | undefined) || headers.host;
  try {
    const originHost = new URL(normalized).host;
    return Boolean(host && originHost === host);
  } catch {
    return false;
  }
}

app.use((req: Request, res: Response, next: NextFunction) => {
  const origin = req.headers.origin;
  if (origin && isAllowedOrigin(origin, req.headers)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  }
  if (req.method === 'OPTIONS') {
    res.status(origin && !isAllowedOrigin(origin, req.headers) ? 403 : 204).end();
    return;
  }
  next();
});

const httpServer = http.createServer(app);
const io = new SocketIOServer(httpServer, {
  allowRequest: (req, callback) => {
    callback(null, isAllowedOrigin(req.headers.origin, req.headers));
  },
});

function setSessionCookie(res: Response, token: string) {
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    partitioned: true,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  });
}

function clearSessionCookie(res: Response) {
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    partitioned: true,
    path: '/',
  });
}

async function resolveOrCreateCollege(collegeName: string, email: string) {
  const normalized = collegeName.replace(/\s+/g, ' ').trim();
  const domain = normalizeDomain(email);

  const existing = await db
    .select()
    .from(colleges)
    .where(sql`lower(regexp_replace(trim(${colleges.name}), '\\s+', ' ', 'g')) = lower(${normalized})`)
    .limit(1);

  if (existing[0]) {
    const college = existing[0];
    const verified = Boolean(
      college.domain && domain && domain === college.domain.toLowerCase(),
    );
    return { college, verified };
  }

  const isAcademicDomain = /\.(edu|ac\.[a-z]{2}|edu\.[a-z]{2})$/i.test(domain);
  const [created] = await db
    .insert(colleges)
    .values({
      name: normalized,
      domain: isAcademicDomain ? domain : null,
      city: null,
    })
    .returning();

  return { college: created, verified: isAcademicDomain };
}

function emitToUser(userId: number, event: string, payload: unknown) {
  io.to(`user:${userId}`).emit(event, payload);
}

async function createAndEmitNotification(params: {
  userId: number;
  title: string;
  body: string;
  type: 'appointment' | 'message' | 'system';
  relatedId?: number;
}) {
  const [row] = await db
    .insert(notifications)
    .values({
      userId: params.userId,
      title: params.title,
      body: params.body,
      type: params.type,
      relatedId: params.relatedId ?? null,
    })
    .returning();
  emitToUser(params.userId, 'notification:new', row);
  return row;
}

function parseTzOffset(raw: unknown): number {
  const num = Number(raw);
  if (!Number.isFinite(num)) return 0;
  return Math.max(-840, Math.min(840, Math.round(num)));
}

function computeMeetingWindow(
  scheduledDate: string,
  startTime: string,
  endTime: string,
  tzOffsetMinutes = 0,
) {
  const dateParts = scheduledDate.split('-').map(Number);
  const startParts = startTime.split(':').map(Number);
  const endParts = endTime.split(':').map(Number);
  if (
    dateParts.length !== 3 ||
    startParts.length < 2 ||
    endParts.length < 2 ||
    dateParts.some(Number.isNaN) ||
    startParts.some(Number.isNaN) ||
    endParts.some(Number.isNaN)
  ) {
    return { state: 'upcoming' as const, canJoin: false };
  }
  const [y, m, d] = dateParts;
  const [sh, sm] = startParts;
  const [eh, em] = endParts;
  const clampedOffset = Math.max(-840, Math.min(840, Math.round(tzOffsetMinutes)));
  const startMs = Date.UTC(y, m - 1, d, sh, sm) + clampedOffset * 60 * 1000;
  const endMs = Date.UTC(y, m - 1, d, eh, em) + clampedOffset * 60 * 1000;
  if (Number.isNaN(startMs) || Number.isNaN(endMs)) {
    return { state: 'upcoming' as const, canJoin: false };
  }
  const now = Date.now();
  const joinOpenMs = startMs - 15 * 60 * 1000;
  const joinCloseMs = endMs + 30 * 60 * 1000;
  if (now >= joinOpenMs && now <= joinCloseMs) {
    return { state: 'active' as const, canJoin: true };
  }
  if (now < joinOpenMs) {
    return { state: 'upcoming' as const, canJoin: false };
  }
  return { state: 'ended' as const, canJoin: false };
}

async function fetchSkillsAndMilestonesForProfiles(profileIds: number[]) {
  const skillsByProfile = new Map<number, string[]>();
  const milestonesByProfile = new Map<
    number,
    Array<{ id: number; year: string; title: string; organization: string; description: string }>
  >();
  if (profileIds.length === 0) return { skillsByProfile, milestonesByProfile };

  const skillRows = await db
    .select({
      alumniProfileId: alumniSkills.alumniProfileId,
      skillName: skills.name,
    })
    .from(alumniSkills)
    .innerJoin(skills, eq(alumniSkills.skillId, skills.id))
    .where(inArray(alumniSkills.alumniProfileId, profileIds));

  for (const row of skillRows) {
    const list = skillsByProfile.get(row.alumniProfileId) ?? [];
    list.push(row.skillName);
    skillsByProfile.set(row.alumniProfileId, list);
  }

  const milestoneRows = await db
    .select()
    .from(careerMilestones)
    .where(inArray(careerMilestones.alumniProfileId, profileIds))
    .orderBy(asc(careerMilestones.sortOrder), asc(careerMilestones.year));

  for (const row of milestoneRows) {
    const list = milestonesByProfile.get(row.alumniProfileId) ?? [];
    list.push({
      id: row.id,
      year: row.year,
      title: row.title,
      organization: row.organization,
      description: row.description,
    });
    milestonesByProfile.set(row.alumniProfileId, list);
  }

  return { skillsByProfile, milestonesByProfile };
}

// =========================================================================
// Socket.IO Authentication & Real-Time Rooms
// =========================================================================
function parseCookieHeader(header: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!header) return result;
  for (const pair of header.split(';')) {
    const eqIdx = pair.indexOf('=');
    if (eqIdx === -1) continue;
    const key = pair.slice(0, eqIdx).trim();
    const val = decodeURIComponent(pair.slice(eqIdx + 1).trim());
    result[key] = val;
  }
  return result;
}

io.use(async (socket, next) => {
  try {
    const handshakeToken =
      typeof socket.handshake.auth?.['token'] === 'string'
        ? socket.handshake.auth['token']
        : null;
    const cookies = parseCookieHeader(socket.handshake.headers.cookie);
    const token = handshakeToken || cookies[SESSION_COOKIE_NAME] || null;
    if (!token) {
      return next(new Error('Unauthorized'));
    }
    const resolved = await resolveTokenToIdentity(token);
    if (!resolved.user) {
      return next(new Error('Unauthorized'));
    }
    socket.data['userId'] = resolved.user.id;
    socket.data['role'] = resolved.user.role;
    socket.data['collegeId'] = resolved.user.collegeId;
    next();
  } catch {
    next(new Error('Unauthorized'));
  }
});

io.on('connection', (socket) => {
  const userId = socket.data['userId'] as number;
  socket.join(`user:${userId}`);

  socket.on('conversation:join', async (conversationIdRaw: unknown) => {
    const conversationId = Number(conversationIdRaw);
    if (!Number.isInteger(conversationId) || conversationId <= 0) return;
    const [conv] = await db
      .select()
      .from(privateConversations)
      .where(eq(privateConversations.id, conversationId))
      .limit(1);
    if (!conv) return;
    if (conv.studentUserId !== userId && conv.alumniUserId !== userId) return;
    socket.join(`conv:${conversationId}`);
  });

  socket.on('conversation:leave', (conversationIdRaw: unknown) => {
    const conversationId = Number(conversationIdRaw);
    if (!Number.isInteger(conversationId) || conversationId <= 0) return;
    socket.leave(`conv:${conversationId}`);
  });
});

// =========================================================================
// Health Check & Public Routes (Landing Page showcase & contact form)
// =========================================================================
app.get('/api/health', async (_req: Request, res: Response) => {
  const configured = Boolean(
    (process.env['SQL_HOST'] && process.env['SQL_DB_NAME']) ||
      (process.env['PGHOST'] && process.env['PGDATABASE']),
  );
  try {
    await db.execute(sql`SELECT 1`);
    res.json({ ok: true, db: 'connected', configured });
  } catch (error) {
    console.error('Health check DB error:', error);
    res.status(503).json({
      ok: false,
      db: 'unavailable',
      configured,
      hint: configured
        ? 'Database host is configured but unreachable or tables are not initialized.'
        : 'Link a PostgreSQL service on Railway (PGHOST, PGPORT, PGUSER, PGPASSWORD, PGDATABASE).',
    });
  }
});

app.get('/api/public/showcase', async (req: Request, res: Response) => {
  try {
    const { token } = extractTokenFromRequest(req);
    const resolved = token ? await resolveTokenToIdentity(token) : { user: null };
    const scopedCollegeId = resolved.user?.collegeId ?? null;
    const scopedCollegeName = resolved.user?.collegeName ?? null;

    const collegeRows = await db
      .select({ id: colleges.id, name: colleges.name, city: colleges.city, domain: colleges.domain })
      .from(colleges)
      .orderBy(asc(colleges.id));

    const featuredRows = await db
      .select({
        profileId: alumniProfiles.id,
        userId: users.id,
        fullName: users.fullName,
        collegeName: colleges.name,
        department: alumniProfiles.department,
        graduationBatch: alumniProfiles.graduationBatch,
        currentCompany: alumniProfiles.currentCompany,
        currentJobRole: alumniProfiles.currentJobRole,
        yearsExperience: alumniProfiles.yearsExperience,
        salaryPackage: alumniProfiles.salaryPackage,
        shareSalary: alumniProfiles.shareSalary,
        bio: alumniProfiles.bio,
        avatarUrl: alumniProfiles.avatarUrl,
        successStory: alumniProfiles.successStory,
      })
      .from(alumniProfiles)
      .innerJoin(users, eq(alumniProfiles.userId, users.id))
      .innerJoin(colleges, eq(alumniProfiles.collegeId, colleges.id))
      .where(
        scopedCollegeId !== null
          ? eq(alumniProfiles.collegeId, scopedCollegeId)
          : eq(alumniProfiles.isFeatured, true),
      )
      .orderBy(desc(alumniProfiles.isFeatured), asc(alumniProfiles.id))
      .limit(4);

    const profileIds = featuredRows.map((r) => r.profileId);
    const { skillsByProfile, milestonesByProfile } =
      await fetchSkillsAndMilestonesForProfiles(profileIds);

    const [alumniCountRow] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(alumniProfiles)
      .where(
        scopedCollegeId !== null ? eq(alumniProfiles.collegeId, scopedCollegeId) : sql`true`,
      );
    const [collegeCountRow] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(colleges);
    const today = new Date().toISOString().slice(0, 10);
    const [slotCountRow] =
      scopedCollegeId !== null
        ? await db
            .select({ count: sql<number>`count(*)::int` })
            .from(availabilitySlots)
            .innerJoin(users, eq(availabilitySlots.alumniUserId, users.id))
            .where(
              and(
                eq(users.collegeId, scopedCollegeId),
                eq(availabilitySlots.isBooked, false),
                eq(availabilitySlots.isUnavailable, false),
                sql`${availabilitySlots.slotDate} >= ${today}`,
              ),
            )
        : await db
            .select({ count: sql<number>`count(*)::int` })
            .from(availabilitySlots)
            .where(
              and(
                eq(availabilitySlots.isBooked, false),
                eq(availabilitySlots.isUnavailable, false),
                sql`${availabilitySlots.slotDate} >= ${today}`,
              ),
            );

    res.json({
      colleges: collegeRows,
      scopedCollegeName,
      featuredAlumni: featuredRows.map((r) => ({
        userId: r.userId,
        fullName: r.fullName,
        collegeName: r.collegeName,
        department: r.department,
        graduationBatch: r.graduationBatch,
        currentCompany: r.currentCompany,
        currentJobRole: r.currentJobRole,
        yearsExperience: r.yearsExperience,
        salaryPackage: r.shareSalary ? r.salaryPackage : null,
        bio: r.bio,
        avatarUrl: r.avatarUrl,
        successStory: r.successStory,
        skills: skillsByProfile.get(r.profileId) ?? [],
        milestones: milestonesByProfile.get(r.profileId) ?? [],
      })),
      counts: {
        alumniCount: alumniCountRow?.count ?? 0,
        collegeCount: collegeCountRow?.count ?? 0,
        openSlotsCount: slotCountRow?.count ?? 0,
      },
    });
  } catch (error) {
    console.error('Failed to load public showcase:', error);
    res.status(500).json({ error: 'Unable to load alumni showcase right now.' });
  }
});

app.post('/api/public/contact', async (req: Request, res: Response) => {
  const parsed = contactSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid input.' });
    return;
  }
  try {
    await db.insert(contactMessages).values(parsed.data);
    res.status(201).json({ ok: true, message: 'Thank you for reaching out. Our team will respond soon.' });
  } catch (error) {
    console.error('Failed to save contact message:', error);
    res.status(500).json({ error: 'Could not send your message. Please try again.' });
  }
});

app.post('/api/public/colleges', async (req: Request, res: Response) => {
  const parsed = registerCollegeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid college details.' });
    return;
  }

  const normalizedName = parsed.data.name.replace(/\s+/g, ' ').trim();
  const normalizedCity = parsed.data.city?.replace(/\s+/g, ' ').trim() || null;
  const normalizedDomain = parsed.data.domain
    ? parsed.data.domain.trim().replace(/^@/, '').toLowerCase()
    : null;

  try {
    const existing = await db
      .select({ id: colleges.id, name: colleges.name })
      .from(colleges)
      .where(
        sql`lower(regexp_replace(trim(${colleges.name}), '\\s+', ' ', 'g')) = lower(${normalizedName})`,
      )
      .limit(1);

    if (existing[0]) {
      res.status(409).json({
        error: `${existing[0].name} is already a registered partner college.`,
      });
      return;
    }

    const [created] = await db
      .insert(colleges)
      .values({
        name: normalizedName,
        city: normalizedCity,
        domain: normalizedDomain,
      })
      .returning({
        id: colleges.id,
        name: colleges.name,
        city: colleges.city,
        domain: colleges.domain,
      });

    res.status(201).json({ college: created });
  } catch (error) {
    const pgCode = (error as { code?: string; cause?: { code?: string } })?.code ||
      (error as { cause?: { code?: string } })?.cause?.code;
    if (pgCode === '23505') {
      res.status(409).json({ error: 'This college is already registered.' });
      return;
    }
    console.error('Failed to register college:', error);
    res.status(500).json({ error: 'Unable to register college right now. Please try again.' });
  }
});

// =========================================================================
// Authentication Routes (Email/Password + JWT and Google Sign-In via Firebase)
// =========================================================================
app.post('/api/auth/register', async (req: Request, res: Response) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid registration details.' });
    return;
  }

  const { fullName, email, password, collegeName, department, graduationYear, role } = parsed.data;
  const normalizedEmail = email.toLowerCase();

  try {
    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, normalizedEmail))
      .limit(1);
    if (existing[0]) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const { college, verified } = await resolveOrCreateCollege(collegeName, normalizedEmail);
    const passwordHash = hashPassword(password);

    const createdUser = await db.transaction(async (tx) => {
      const [userRow] = await tx
        .insert(users)
        .values({
          email: normalizedEmail,
          passwordHash,
          fullName,
          role,
          collegeId: college.id,
          department,
          graduationYear,
          collegeEmailVerified: verified,
        })
        .returning();

      if (role === 'alumni') {
        await tx.insert(alumniProfiles).values({
          userId: userRow.id,
          collegeId: college.id,
          department,
          graduationBatch: graduationYear,
          currentCompany: 'Add your company',
          currentJobRole: 'Alumni Mentor',
          yearsExperience: Math.max(0, new Date().getFullYear() - graduationYear),
          bio: '',
          shareSalary: false,
        });
      } else {
        await tx.insert(studentProfiles).values({
          userId: userRow.id,
          collegeId: college.id,
          department,
          graduationYear,
          bio: '',
          careerInterests: '',
        });
      }
      return userRow;
    });

    const token = signSessionToken({
      sub: createdUser.id,
      email: createdUser.email,
      role: createdUser.role as 'student' | 'alumni',
      collegeId: createdUser.collegeId,
    });
    setSessionCookie(res, token);

    const authUser = await loadUserById(createdUser.id);
    res.status(201).json({ token, user: authUser });
  } catch (error) {
    console.error('Registration failed:', error);
    res.status(500).json({ error: 'Unable to create your account right now.' });
  }
});

app.post('/api/auth/login', async (req: Request, res: Response) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid credentials.' });
    return;
  }

  const normalizedEmail = parsed.data.email.toLowerCase();
  try {
    const [row] = await db
      .select()
      .from(users)
      .where(eq(users.email, normalizedEmail))
      .limit(1);

    if (!row || !row.passwordHash || !verifyPassword(parsed.data.password, row.passwordHash)) {
      res.status(401).json({ error: 'Incorrect email or password.' });
      return;
    }

    const token = signSessionToken({
      sub: row.id,
      email: row.email,
      role: row.role as 'student' | 'alumni',
      collegeId: row.collegeId,
    });
    setSessionCookie(res, token);

    const authUser = await loadUserById(row.id);
    res.json({ token, user: authUser });
  } catch (error) {
    console.error('Login failed:', error);
    res.status(500).json({ error: 'Unable to sign in right now.' });
  }
});

app.post('/api/auth/google-session', async (req: Request, res: Response) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing Google sign-in token.' });
    return;
  }
  const idToken = authHeader.slice('Bearer '.length).trim();
  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    const email = (decoded.email ?? '').toLowerCase();
    if (!email) {
      res.status(400).json({ error: 'Google account did not return an email address.' });
      return;
    }

    let [existing] = await db
      .select()
      .from(users)
      .where(eq(users.uid, decoded.uid))
      .limit(1);

    if (!existing) {
      const [byEmail] = await db
        .select()
        .from(users)
        .where(eq(users.email, email))
        .limit(1);
      if (byEmail) {
        const [updated] = await db
          .update(users)
          .set({ uid: decoded.uid, updatedAt: new Date() })
          .where(eq(users.id, byEmail.id))
          .returning();
        existing = updated;
      }
    }

    if (!existing) {
      res.json({
        needsOnboarding: true,
        profile: {
          email,
          fullName: typeof decoded.name === 'string' ? decoded.name : '',
          avatarUrl: typeof decoded.picture === 'string' ? decoded.picture : null,
        },
      });
      return;
    }

    const token = signSessionToken({
      sub: existing.id,
      email: existing.email,
      role: existing.role as 'student' | 'alumni',
      collegeId: existing.collegeId,
    });
    setSessionCookie(res, token);

    const authUser = await loadUserById(existing.id);
    res.json({ needsOnboarding: false, token, user: authUser });
  } catch (error) {
    console.error('Google session check failed:', error);
    res.status(401).json({ error: 'Unable to verify Google sign-in.' });
  }
});

app.post('/api/auth/google-onboard', async (req: Request, res: Response) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing Google sign-in token.' });
    return;
  }
  const idToken = authHeader.slice('Bearer '.length).trim();

  const parsed = googleOnboardingSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid profile details.' });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    const email = (decoded.email ?? '').toLowerCase();
    if (!email) {
      res.status(400).json({ error: 'Google account did not provide an email.' });
      return;
    }

    const [existing] = await db
      .select()
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    if (existing) {
      const token = signSessionToken({
        sub: existing.id,
        email: existing.email,
        role: existing.role as 'student' | 'alumni',
        collegeId: existing.collegeId,
      });
      setSessionCookie(res, token);
      const authUser = await loadUserById(existing.id);
      res.json({ token, user: authUser });
      return;
    }

    const { college, verified } = await resolveOrCreateCollege(parsed.data.collegeName, email);
    const displayName =
      parsed.data.fullName || (typeof decoded.name === 'string' ? decoded.name : email.split('@')[0]);
    const avatarUrl = typeof decoded.picture === 'string' ? decoded.picture : null;

    const createdUser = await db.transaction(async (tx) => {
      const [userRow] = await tx
        .insert(users)
        .values({
          uid: decoded.uid,
          email,
          passwordHash: null,
          fullName: displayName,
          role: parsed.data.role,
          collegeId: college.id,
          department: parsed.data.department,
          graduationYear: parsed.data.graduationYear,
          avatarUrl,
          collegeEmailVerified: verified,
        })
        .returning();

      if (parsed.data.role === 'alumni') {
        await tx.insert(alumniProfiles).values({
          userId: userRow.id,
          collegeId: college.id,
          department: parsed.data.department,
          graduationBatch: parsed.data.graduationYear,
          currentCompany: 'Add your company',
          currentJobRole: 'Alumni Mentor',
          yearsExperience: Math.max(0, new Date().getFullYear() - parsed.data.graduationYear),
          bio: '',
          avatarUrl,
          shareSalary: false,
        });
      } else {
        await tx.insert(studentProfiles).values({
          userId: userRow.id,
          collegeId: college.id,
          department: parsed.data.department,
          graduationYear: parsed.data.graduationYear,
          bio: '',
          careerInterests: '',
          avatarUrl,
        });
      }
      return userRow;
    });

    const token = signSessionToken({
      sub: createdUser.id,
      email: createdUser.email,
      role: createdUser.role as 'student' | 'alumni',
      collegeId: createdUser.collegeId,
    });
    setSessionCookie(res, token);

    const authUser = await loadUserById(createdUser.id);
    res.status(201).json({ token, user: authUser });
  } catch (error) {
    console.error('Google onboarding failed:', error);
    res.status(500).json({ error: 'Unable to complete onboarding.' });
  }
});

app.post('/api/auth/logout', (req: Request, res: Response) => {
  if (!verifyCsrfForCookieMutation(req)) {
    res.status(403).json({ error: 'Invalid origin.' });
    return;
  }
  clearSessionCookie(res);
  res.json({ ok: true });
});

app.get('/api/auth/me', async (req: Request, res: Response) => {
  const { token } = extractTokenFromRequest(req);
  if (!token) {
    res.json({ user: null });
    return;
  }
  const resolved = await resolveTokenToIdentity(token);
  if (!resolved.user) {
    res.json({ user: null });
    return;
  }

  const [unreadNotif] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(notifications)
    .where(and(eq(notifications.userId, resolved.user.id), eq(notifications.isRead, false)));

  const userConvs = await db
    .select({ id: privateConversations.id })
    .from(privateConversations)
    .where(
      sql`${privateConversations.studentUserId} = ${resolved.user.id} OR ${privateConversations.alumniUserId} = ${resolved.user.id}`,
    );
  const convIds = userConvs.map((c) => c.id);
  let unreadMessages = 0;
  if (convIds.length > 0) {
    const [unreadMsgRow] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(messages)
      .where(
        and(
          inArray(messages.conversationId, convIds),
          ne(messages.senderUserId, resolved.user.id),
          eq(messages.isRead, false),
        ),
      );
    unreadMessages = unreadMsgRow?.count ?? 0;
  }

  res.json({
    user: resolved.user,
    unreadNotifications: unreadNotif?.count ?? 0,
    unreadMessages,
  });
});

// =========================================================================
// Profile Management Routes
// =========================================================================
app.get('/api/profile/me', requireAuth, async (req: AuthRequest, res: Response) => {
  const authUser = req.authUser!;
  try {
    if (authUser.role === 'alumni') {
      const [profile] = await db
        .select()
        .from(alumniProfiles)
        .where(eq(alumniProfiles.userId, authUser.id))
        .limit(1);

      const { skillsByProfile, milestonesByProfile } = profile
        ? await fetchSkillsAndMilestonesForProfiles([profile.id])
        : { skillsByProfile: new Map(), milestonesByProfile: new Map() };

      res.json({
        user: authUser,
        alumniProfile: profile
          ? {
              ...profile,
              skills: skillsByProfile.get(profile.id) ?? [],
              milestones: milestonesByProfile.get(profile.id) ?? [],
            }
          : null,
      });
    } else {
      const [profile] = await db
        .select()
        .from(studentProfiles)
        .where(eq(studentProfiles.userId, authUser.id))
        .limit(1);

      res.json({
        user: authUser,
        studentProfile: profile ?? null,
      });
    }
  } catch (error) {
    console.error('Failed to fetch profile:', error);
    res.status(500).json({ error: 'Could not load your profile.' });
  }
});

app.put(
  '/api/profile/alumni',
  requireAuth,
  requireRole('alumni'),
  async (req: AuthRequest, res: Response) => {
    const authUser = req.authUser!;
    const parsed = alumniProfileUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid profile data.' });
      return;
    }

    const data = parsed.data;
    if (!isValidHttpUrl(data.linkedinUrl) || !isValidHttpUrl(data.avatarUrl)) {
      res.status(400).json({ error: 'Please use valid http or https links for URLs.' });
      return;
    }

    try {
      await db.transaction(async (tx) => {
        await tx
          .update(users)
          .set({
            fullName: data.fullName,
            department: data.department,
            graduationYear: data.graduationBatch,
            avatarUrl: data.avatarUrl ?? authUser.avatarUrl,
            updatedAt: new Date(),
          })
          .where(eq(users.id, authUser.id));

        const [existingProfile] = await tx
          .select()
          .from(alumniProfiles)
          .where(eq(alumniProfiles.userId, authUser.id))
          .limit(1);

        let profileId: number;
        if (existingProfile) {
          await tx
            .update(alumniProfiles)
            .set({
              department: data.department,
              graduationBatch: data.graduationBatch,
              currentCompany: data.currentCompany,
              currentJobRole: data.currentJobRole,
              yearsExperience: data.yearsExperience,
              salaryPackage: data.salaryPackage || null,
              shareSalary: data.shareSalary,
              bio: data.bio,
              linkedinUrl: data.linkedinUrl || null,
              avatarUrl: data.avatarUrl ?? existingProfile.avatarUrl,
              updatedAt: new Date(),
            })
            .where(eq(alumniProfiles.id, existingProfile.id));
          profileId = existingProfile.id;
        } else {
          const [inserted] = await tx
            .insert(alumniProfiles)
            .values({
              userId: authUser.id,
              collegeId: authUser.collegeId,
              department: data.department,
              graduationBatch: data.graduationBatch,
              currentCompany: data.currentCompany,
              currentJobRole: data.currentJobRole,
              yearsExperience: data.yearsExperience,
              salaryPackage: data.salaryPackage || null,
              shareSalary: data.shareSalary,
              bio: data.bio,
              linkedinUrl: data.linkedinUrl || null,
              avatarUrl: data.avatarUrl || null,
            })
            .returning();
          profileId = inserted.id;
        }

        // Sync skills
        await tx.delete(alumniSkills).where(eq(alumniSkills.alumniProfileId, profileId));
        const uniqueSkills = Array.from(
          new Set(data.skills.map((s) => s.trim()).filter(Boolean)),
        );
        for (const skillName of uniqueSkills) {
          await tx
            .insert(skills)
            .values({ name: skillName })
            .onConflictDoNothing({ target: skills.name });
          const [skillRow] = await tx
            .select()
            .from(skills)
            .where(eq(skills.name, skillName))
            .limit(1);
          if (skillRow) {
            await tx
              .insert(alumniSkills)
              .values({ alumniProfileId: profileId, skillId: skillRow.id })
              .onConflictDoNothing();
          }
        }

        // Sync career journey milestones if provided
        if (Array.isArray(data.milestones)) {
          await tx
            .delete(careerMilestones)
            .where(eq(careerMilestones.alumniProfileId, profileId));
          for (let i = 0; i < data.milestones.length; i += 1) {
            const m = data.milestones[i];
            await tx.insert(careerMilestones).values({
              alumniProfileId: profileId,
              year: m.year,
              title: m.title,
              organization: m.organization,
              description: m.description ?? '',
              sortOrder: i,
            });
          }
        }
      });

      const refreshedUser = await loadUserById(authUser.id);
      res.json({ ok: true, user: refreshedUser });
    } catch (error) {
      console.error('Failed to update alumni profile:', error);
      res.status(500).json({ error: 'Unable to update your alumni profile.' });
    }
  },
);

app.put(
  '/api/profile/student',
  requireAuth,
  requireRole('student'),
  async (req: AuthRequest, res: Response) => {
    const authUser = req.authUser!;
    const parsed = studentProfileUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid profile data.' });
      return;
    }

    const data = parsed.data;
    if (!isValidHttpUrl(data.linkedinUrl) || !isValidHttpUrl(data.avatarUrl)) {
      res.status(400).json({ error: 'Please use valid http or https links for URLs.' });
      return;
    }

    try {
      await db.transaction(async (tx) => {
        await tx
          .update(users)
          .set({
            fullName: data.fullName,
            department: data.department,
            graduationYear: data.graduationYear,
            avatarUrl: data.avatarUrl ?? authUser.avatarUrl,
            updatedAt: new Date(),
          })
          .where(eq(users.id, authUser.id));

        await tx
          .insert(studentProfiles)
          .values({
            userId: authUser.id,
            collegeId: authUser.collegeId,
            department: data.department,
            graduationYear: data.graduationYear,
            bio: data.bio,
            careerInterests: data.careerInterests,
            linkedinUrl: data.linkedinUrl || null,
            avatarUrl: data.avatarUrl ?? authUser.avatarUrl,
          })
          .onConflictDoUpdate({
            target: studentProfiles.userId,
            set: {
              department: data.department,
              graduationYear: data.graduationYear,
              bio: data.bio,
              careerInterests: data.careerInterests,
              linkedinUrl: data.linkedinUrl || null,
              avatarUrl: data.avatarUrl ?? authUser.avatarUrl,
              updatedAt: new Date(),
            },
          });
      });

      const refreshedUser = await loadUserById(authUser.id);
      res.json({ ok: true, user: refreshedUser });
    } catch (error) {
      console.error('Failed to update student profile:', error);
      res.status(500).json({ error: 'Unable to update your profile.' });
    }
  },
);

// =========================================================================
// Explore Alumni (Strictly Scoped to User's College)
// =========================================================================
app.get('/api/alumni', requireAuth, async (req: AuthRequest, res: Response) => {
  const authUser = req.authUser!;
  const search = typeof req.query['search'] === 'string' ? req.query['search'].trim().toLowerCase() : '';
  const department = typeof req.query['department'] === 'string' ? req.query['department'].trim() : '';
  const batch = typeof req.query['batch'] === 'string' ? req.query['batch'].trim() : '';
  const company = typeof req.query['company'] === 'string' ? req.query['company'].trim() : '';
  const jobRole = typeof req.query['role'] === 'string' ? req.query['role'].trim() : '';
  const skillFilter = typeof req.query['skill'] === 'string' ? req.query['skill'].trim().toLowerCase() : '';

  try {
    const rows = await db
      .select({
        profileId: alumniProfiles.id,
        userId: users.id,
        fullName: users.fullName,
        collegeName: colleges.name,
        department: alumniProfiles.department,
        graduationBatch: alumniProfiles.graduationBatch,
        currentCompany: alumniProfiles.currentCompany,
        currentJobRole: alumniProfiles.currentJobRole,
        yearsExperience: alumniProfiles.yearsExperience,
        salaryPackage: alumniProfiles.salaryPackage,
        shareSalary: alumniProfiles.shareSalary,
        bio: alumniProfiles.bio,
        linkedinUrl: alumniProfiles.linkedinUrl,
        avatarUrl: alumniProfiles.avatarUrl,
      })
      .from(alumniProfiles)
      .innerJoin(users, eq(alumniProfiles.userId, users.id))
      .innerJoin(colleges, eq(alumniProfiles.collegeId, colleges.id))
      .where(eq(alumniProfiles.collegeId, authUser.collegeId))
      .orderBy(asc(users.fullName));

    const profileIds = rows.map((r) => r.profileId);
    const { skillsByProfile } = await fetchSkillsAndMilestonesForProfiles(profileIds);

    const alumniUserIds = rows.map((r) => r.userId);
    const today = new Date().toISOString().slice(0, 10);
    const openSlotCounts = new Map<number, number>();
    if (alumniUserIds.length > 0) {
      const slotRows = await db
        .select({
          alumniUserId: availabilitySlots.alumniUserId,
          count: sql<number>`count(*)::int`,
        })
        .from(availabilitySlots)
        .where(
          and(
            inArray(availabilitySlots.alumniUserId, alumniUserIds),
            eq(availabilitySlots.isBooked, false),
            eq(availabilitySlots.isUnavailable, false),
            sql`${availabilitySlots.slotDate} >= ${today}`,
          ),
        )
        .groupBy(availabilitySlots.alumniUserId);

      for (const s of slotRows) openSlotCounts.set(s.alumniUserId, s.count);
    }

    const enriched = rows
      .filter((r) => r.userId !== authUser.id)
      .map((r) => ({
        userId: r.userId,
        fullName: r.fullName,
        collegeName: r.collegeName,
        department: r.department,
        graduationBatch: r.graduationBatch,
        currentCompany: r.currentCompany,
        currentJobRole: r.currentJobRole,
        yearsExperience: r.yearsExperience,
        salaryPackage: r.shareSalary ? r.salaryPackage : null,
        bio: r.bio,
        linkedinUrl: r.linkedinUrl,
        avatarUrl: r.avatarUrl,
        skills: skillsByProfile.get(r.profileId) ?? [],
        openSlotsCount: openSlotCounts.get(r.userId) ?? 0,
      }));

    // Collect facet options across all same-college alumni before filtering
    const departments = Array.from(new Set(enriched.map((a) => a.department))).sort();
    const batches = Array.from(new Set(enriched.map((a) => String(a.graduationBatch)))).sort(
      (a, b) => Number(b) - Number(a),
    );
    const companies = Array.from(new Set(enriched.map((a) => a.currentCompany))).sort();
    const roles = Array.from(new Set(enriched.map((a) => a.currentJobRole))).sort();
    const skillOptions = Array.from(new Set(enriched.flatMap((a) => a.skills))).sort();

    const filtered = enriched.filter((a) => {
      if (department && a.department !== department) return false;
      if (batch && String(a.graduationBatch) !== batch) return false;
      if (company && a.currentCompany !== company) return false;
      if (jobRole && a.currentJobRole !== jobRole) return false;
      if (skillFilter && !a.skills.some((s) => s.toLowerCase().includes(skillFilter))) {
        return false;
      }
      if (search) {
        const haystack = [
          a.fullName,
          a.department,
          a.currentCompany,
          a.currentJobRole,
          String(a.graduationBatch),
          ...a.skills,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(search)) return false;
      }
      return true;
    });

    res.json({
      collegeName: authUser.collegeName,
      alumni: filtered,
      facets: { departments, batches, companies, roles, skills: skillOptions },
    });
  } catch (error) {
    console.error('Failed to explore alumni:', error);
    res.status(500).json({ error: 'Unable to load alumni from your college.' });
  }
});

app.get('/api/alumni/:userId', requireAuth, async (req: AuthRequest, res: Response) => {
  const authUser = req.authUser!;
  const targetUserId = Number(req.params['userId']);
  if (!Number.isInteger(targetUserId) || targetUserId <= 0) {
    res.status(400).json({ error: 'Invalid alumnus ID.' });
    return;
  }

  try {
    const [row] = await db
      .select({
        profileId: alumniProfiles.id,
        userId: users.id,
        collegeId: alumniProfiles.collegeId,
        fullName: users.fullName,
        collegeName: colleges.name,
        department: alumniProfiles.department,
        graduationBatch: alumniProfiles.graduationBatch,
        currentCompany: alumniProfiles.currentCompany,
        currentJobRole: alumniProfiles.currentJobRole,
        yearsExperience: alumniProfiles.yearsExperience,
        salaryPackage: alumniProfiles.salaryPackage,
        shareSalary: alumniProfiles.shareSalary,
        bio: alumniProfiles.bio,
        linkedinUrl: alumniProfiles.linkedinUrl,
        avatarUrl: alumniProfiles.avatarUrl,
      })
      .from(alumniProfiles)
      .innerJoin(users, eq(alumniProfiles.userId, users.id))
      .innerJoin(colleges, eq(alumniProfiles.collegeId, colleges.id))
      .where(eq(users.id, targetUserId))
      .limit(1);

    if (!row) {
      res.status(404).json({ error: 'Alumnus profile not found.' });
      return;
    }

    if (row.collegeId !== authUser.collegeId) {
      res.status(403).json({
        error: 'You can only view alumni profiles from your own registered college.',
      });
      return;
    }

    const { skillsByProfile, milestonesByProfile } =
      await fetchSkillsAndMilestonesForProfiles([row.profileId]);

    const today = new Date().toISOString().slice(0, 10);
    const slotRows = await db
      .select({
        id: availabilitySlots.id,
        slotDate: availabilitySlots.slotDate,
        startTime: availabilitySlots.startTime,
        endTime: availabilitySlots.endTime,
        isBooked: availabilitySlots.isBooked,
        isUnavailable: availabilitySlots.isUnavailable,
      })
      .from(availabilitySlots)
      .where(
        and(
          eq(availabilitySlots.alumniUserId, row.userId),
          sql`${availabilitySlots.slotDate} >= ${today}`,
        ),
      )
      .orderBy(asc(availabilitySlots.slotDate), asc(availabilitySlots.startTime));

    let studentPendingSlotIds: number[] = [];
    if (authUser.role === 'student' && slotRows.length > 0) {
      const reqRows = await db
        .select({ slotId: appointmentRequests.slotId })
        .from(appointmentRequests)
        .where(
          and(
            eq(appointmentRequests.studentUserId, authUser.id),
            eq(appointmentRequests.alumniUserId, row.userId),
            eq(appointmentRequests.status, 'pending'),
          ),
        );
      studentPendingSlotIds = reqRows.map((r) => r.slotId);
    }

    res.json({
      alumnus: {
        userId: row.userId,
        fullName: row.fullName,
        collegeName: row.collegeName,
        department: row.department,
        graduationBatch: row.graduationBatch,
        currentCompany: row.currentCompany,
        currentJobRole: row.currentJobRole,
        yearsExperience: row.yearsExperience,
        salaryPackage: row.shareSalary ? row.salaryPackage : null,
        bio: row.bio,
        linkedinUrl: row.linkedinUrl,
        avatarUrl: row.avatarUrl,
        skills: skillsByProfile.get(row.profileId) ?? [],
        milestones: milestonesByProfile.get(row.profileId) ?? [],
      },
      slots: slotRows.map((s) => ({
        ...s,
        requestedByMe: studentPendingSlotIds.includes(s.id),
      })),
    });
  } catch (error) {
    console.error('Failed to load alumnus detail:', error);
    res.status(500).json({ error: 'Unable to load alumnus profile.' });
  }
});

// =========================================================================
// Same-College Student Directory & Maintained Profiles (Alumni View)
// =========================================================================
app.get(
  '/api/students',
  requireAuth,
  requireRole('alumni'),
  async (req: AuthRequest, res: Response) => {
    const authUser = req.authUser!;
    try {
      const studentRows = await db
        .select({
          userId: users.id,
          fullName: users.fullName,
          collegeName: colleges.name,
          department: users.department,
          graduationYear: users.graduationYear,
          avatarUrl: users.avatarUrl,
          collegeEmailVerified: users.collegeEmailVerified,
          bio: studentProfiles.bio,
          careerInterests: studentProfiles.careerInterests,
          linkedinUrl: studentProfiles.linkedinUrl,
        })
        .from(users)
        .innerJoin(colleges, eq(users.collegeId, colleges.id))
        .leftJoin(studentProfiles, eq(studentProfiles.userId, users.id))
        .where(and(eq(users.collegeId, authUser.collegeId), eq(users.role, 'student')))
        .orderBy(asc(users.fullName));

      const convRows = await db
        .select({
          id: privateConversations.id,
          studentUserId: privateConversations.studentUserId,
        })
        .from(privateConversations)
        .where(eq(privateConversations.alumniUserId, authUser.id));

      const convMap = new Map(convRows.map((c) => [c.studentUserId, c.id]));

      const apptCounts = await db
        .select({
          studentUserId: confirmedAppointments.studentUserId,
          count: sql<number>`count(*)::int`,
        })
        .from(confirmedAppointments)
        .where(eq(confirmedAppointments.alumniUserId, authUser.id))
        .groupBy(confirmedAppointments.studentUserId);

      const apptMap = new Map(apptCounts.map((a) => [a.studentUserId, a.count]));

      res.json({
        collegeName: authUser.collegeName,
        students: studentRows.map((s) => ({
          userId: s.userId,
          fullName: s.fullName,
          collegeName: s.collegeName,
          department: s.department,
          graduationYear: s.graduationYear,
          avatarUrl: s.avatarUrl,
          collegeEmailVerified: s.collegeEmailVerified,
          bio: s.bio ?? '',
          careerInterests: s.careerInterests ?? '',
          linkedinUrl: s.linkedinUrl ?? null,
          conversationId: convMap.get(s.userId) ?? null,
          appointmentCount: apptMap.get(s.userId) ?? 0,
        })),
      });
    } catch (error) {
      console.error('Failed to list college students:', error);
      res.status(500).json({ error: 'Unable to load students from your college.' });
    }
  },
);

app.get(
  '/api/students/:userId',
  requireAuth,
  requireRole('alumni'),
  async (req: AuthRequest, res: Response) => {
    const authUser = req.authUser!;
    const targetUserId = Number(req.params['userId']);
    if (!Number.isInteger(targetUserId) || targetUserId <= 0) {
      res.status(400).json({ error: 'Invalid student ID.' });
      return;
    }

    try {
      const [row] = await db
        .select({
          userId: users.id,
          collegeId: users.collegeId,
          fullName: users.fullName,
          collegeName: colleges.name,
          department: users.department,
          graduationYear: users.graduationYear,
          avatarUrl: users.avatarUrl,
          collegeEmailVerified: users.collegeEmailVerified,
          bio: studentProfiles.bio,
          careerInterests: studentProfiles.careerInterests,
          linkedinUrl: studentProfiles.linkedinUrl,
        })
        .from(users)
        .innerJoin(colleges, eq(users.collegeId, colleges.id))
        .leftJoin(studentProfiles, eq(studentProfiles.userId, users.id))
        .where(and(eq(users.id, targetUserId), eq(users.role, 'student')))
        .limit(1);

      if (!row) {
        res.status(404).json({ error: 'Student profile not found.' });
        return;
      }
      if (row.collegeId !== authUser.collegeId) {
        res.status(403).json({
          error: 'You can only view student profiles from your own registered college.',
        });
        return;
      }

      const history = await db
        .select({
          id: confirmedAppointments.id,
          scheduledDate: confirmedAppointments.scheduledDate,
          startTime: confirmedAppointments.startTime,
          endTime: confirmedAppointments.endTime,
          topic: confirmedAppointments.topic,
          status: confirmedAppointments.status,
        })
        .from(confirmedAppointments)
        .where(
          and(
            eq(confirmedAppointments.studentUserId, row.userId),
            eq(confirmedAppointments.alumniUserId, authUser.id),
          ),
        )
        .orderBy(desc(confirmedAppointments.scheduledDate));

      res.json({
        student: {
          userId: row.userId,
          fullName: row.fullName,
          collegeName: row.collegeName,
          department: row.department,
          graduationYear: row.graduationYear,
          avatarUrl: row.avatarUrl,
          collegeEmailVerified: row.collegeEmailVerified,
          bio: row.bio ?? '',
          careerInterests: row.careerInterests ?? '',
          linkedinUrl: row.linkedinUrl ?? null,
        },
        appointments: history,
      });
    } catch (error) {
      console.error('Failed to load student detail:', error);
      res.status(500).json({ error: 'Unable to load student profile.' });
    }
  },
);

// =========================================================================
// Alumni Availability Management
// =========================================================================
app.get(
  '/api/availability/mine',
  requireAuth,
  requireRole('alumni'),
  async (req: AuthRequest, res: Response) => {
    const authUser = req.authUser!;
    try {
      const slots = await db
        .select({
          id: availabilitySlots.id,
          slotDate: availabilitySlots.slotDate,
          startTime: availabilitySlots.startTime,
          endTime: availabilitySlots.endTime,
          isBooked: availabilitySlots.isBooked,
          isUnavailable: availabilitySlots.isUnavailable,
        })
        .from(availabilitySlots)
        .where(eq(availabilitySlots.alumniUserId, authUser.id))
        .orderBy(asc(availabilitySlots.slotDate), asc(availabilitySlots.startTime));

      const bookedRows = await db
        .select({
          slotId: confirmedAppointments.slotId,
          studentName: users.fullName,
          topic: confirmedAppointments.topic,
          status: confirmedAppointments.status,
        })
        .from(confirmedAppointments)
        .innerJoin(users, eq(confirmedAppointments.studentUserId, users.id))
        .where(
          and(
            eq(confirmedAppointments.alumniUserId, authUser.id),
            eq(confirmedAppointments.status, 'confirmed'),
          ),
        );

      const bookingMap = new Map(bookedRows.map((b) => [b.slotId, b]));

      res.json({
        slots: slots.map((s) => ({
          ...s,
          booking: bookingMap.get(s.id) ?? null,
        })),
      });
    } catch (error) {
      console.error('Failed to load availability slots:', error);
      res.status(500).json({ error: 'Unable to load your availability slots.' });
    }
  },
);

app.post(
  '/api/availability',
  requireAuth,
  requireRole('alumni'),
  async (req: AuthRequest, res: Response) => {
    const authUser = req.authUser!;
    const parsed = createSlotsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid availability slot.' });
      return;
    }

    try {
      const created = [];
      for (const s of parsed.data.slots) {
        if (s.endTime <= s.startTime) {
          res.status(400).json({ error: 'End time must be after start time.' });
          return;
        }
        const [inserted] = await db
          .insert(availabilitySlots)
          .values({
            alumniUserId: authUser.id,
            slotDate: parsed.data.slotDate,
            startTime: s.startTime,
            endTime: s.endTime,
            isBooked: false,
          })
          .onConflictDoNothing()
          .returning();
        if (inserted) created.push(inserted);
      }
      res.status(201).json({ createdCount: created.length, slots: created });
    } catch (error) {
      console.error('Failed to create availability slots:', error);
      res.status(500).json({ error: 'Unable to save availability slots.' });
    }
  },
);

app.put(
  '/api/availability/:id',
  requireAuth,
  requireRole('alumni'),
  async (req: AuthRequest, res: Response) => {
    const authUser = req.authUser!;
    const slotId = Number(req.params['id']);
    if (!Number.isInteger(slotId) || slotId <= 0) {
      res.status(400).json({ error: 'Invalid slot ID.' });
      return;
    }

    const parsed = updateSlotSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid slot update.' });
      return;
    }

    try {
      const [existing] = await db
        .select()
        .from(availabilitySlots)
        .where(eq(availabilitySlots.id, slotId))
        .limit(1);

      if (!existing || existing.alumniUserId !== authUser.id) {
        res.status(404).json({ error: 'Availability slot not found.' });
        return;
      }

      if (existing.isBooked) {
        res.status(409).json({
          error: 'This slot is already booked. Cancel the appointment before editing it.',
        });
        return;
      }

      const nextDate = parsed.data.slotDate ?? existing.slotDate;
      const nextStart = parsed.data.startTime ?? existing.startTime;
      const nextEnd = parsed.data.endTime ?? existing.endTime;
      const nextUnavailable = parsed.data.isUnavailable ?? existing.isUnavailable;

      if (nextEnd <= nextStart) {
        res.status(400).json({ error: 'End time must be after start time.' });
        return;
      }

      const [updated] = await db
        .update(availabilitySlots)
        .set({
          slotDate: nextDate,
          startTime: nextStart,
          endTime: nextEnd,
          isUnavailable: nextUnavailable,
        })
        .where(eq(availabilitySlots.id, slotId))
        .returning({
          id: availabilitySlots.id,
          slotDate: availabilitySlots.slotDate,
          startTime: availabilitySlots.startTime,
          endTime: availabilitySlots.endTime,
          isBooked: availabilitySlots.isBooked,
          isUnavailable: availabilitySlots.isUnavailable,
        });

      res.json({ slot: updated });
    } catch (error) {
      const pgCode = (error as { code?: string; cause?: { code?: string } })?.code ||
        (error as { cause?: { code?: string } })?.cause?.code;
      if (pgCode === '23505') {
        res.status(409).json({ error: 'You already have a slot at that date and time.' });
        return;
      }
      console.error('Failed to update availability slot:', error);
      res.status(500).json({ error: 'Unable to update availability slot.' });
    }
  },
);

app.delete(
  '/api/availability/:id',
  requireAuth,
  requireRole('alumni'),
  async (req: AuthRequest, res: Response) => {
    const authUser = req.authUser!;
    const slotId = Number(req.params['id']);
    if (!Number.isInteger(slotId) || slotId <= 0) {
      res.status(400).json({ error: 'Invalid slot ID.' });
      return;
    }

    try {
      const [slot] = await db
        .select()
        .from(availabilitySlots)
        .where(eq(availabilitySlots.id, slotId))
        .limit(1);

      if (!slot || slot.alumniUserId !== authUser.id) {
        res.status(404).json({ error: 'Availability slot not found.' });
        return;
      }
      if (slot.isBooked) {
        res.status(409).json({
          error: 'This slot is already booked. Cancel the appointment before removing it.',
        });
        return;
      }

      await db.delete(availabilitySlots).where(eq(availabilitySlots.id, slotId));
      res.json({ ok: true });
    } catch (error) {
      console.error('Failed to delete slot:', error);
      res.status(500).json({ error: 'Unable to remove slot.' });
    }
  },
);

// =========================================================================
// Appointment Requests, Double-Booking Transaction Lock & Video Calls
// =========================================================================
app.post(
  '/api/appointments/requests',
  requireAuth,
  requireRole('student'),
  async (req: AuthRequest, res: Response) => {
    const authUser = req.authUser!;
    const parsed = createAppointmentRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid booking request.' });
      return;
    }

    try {
      const result = await db.transaction(async (tx) => {
        const [slot] = await tx
          .select()
          .from(availabilitySlots)
          .where(eq(availabilitySlots.id, parsed.data.slotId))
          .for('update');

        if (!slot) {
          throw new Error('SLOT_NOT_FOUND');
        }
        if (slot.isBooked) {
          throw new Error('SLOT_BOOKED');
        }
        if (slot.isUnavailable) {
          throw new Error('SLOT_UNAVAILABLE');
        }

        const [alumniUser] = await tx
          .select()
          .from(users)
          .where(eq(users.id, slot.alumniUserId))
          .limit(1);

        if (!alumniUser || alumniUser.role !== 'alumni' || alumniUser.collegeId !== authUser.collegeId) {
          throw new Error('COLLEGE_MISMATCH');
        }

        const existingReq = await tx
          .select()
          .from(appointmentRequests)
          .where(
            and(
              eq(appointmentRequests.slotId, slot.id),
              eq(appointmentRequests.studentUserId, authUser.id),
              eq(appointmentRequests.status, 'pending'),
            ),
          )
          .limit(1);

        if (existingReq[0]) {
          throw new Error('DUPLICATE_REQUEST');
        }

        const [requestRow] = await tx
          .insert(appointmentRequests)
          .values({
            slotId: slot.id,
            studentUserId: authUser.id,
            alumniUserId: alumniUser.id,
            topic: parsed.data.topic,
            notes: parsed.data.notes ?? '',
            status: 'pending',
          })
          .returning();

        return { requestRow, slot, alumniUser };
      });

      await createAndEmitNotification({
        userId: result.alumniUser.id,
        title: 'New appointment request',
        body: `${authUser.fullName} requested ${result.slot.slotDate} at ${result.slot.startTime} for "${result.requestRow.topic}".`,
        type: 'appointment',
        relatedId: result.requestRow.id,
      });

      emitToUser(result.alumniUser.id, 'appointment:updated', { requestId: result.requestRow.id });
      res.status(201).json({ request: result.requestRow });
    } catch (error) {
      const code = error instanceof Error ? error.message : '';
      if (code === 'SLOT_NOT_FOUND') {
        res.status(404).json({ error: 'Selected slot was not found.' });
        return;
      }
      if (code === 'SLOT_BOOKED') {
        res.status(409).json({ error: 'This slot has already been booked by another student.' });
        return;
      }
      if (code === 'SLOT_UNAVAILABLE') {
        res.status(409).json({ error: 'This slot has been marked unavailable by the alumnus.' });
        return;
      }
      if (code === 'COLLEGE_MISMATCH') {
        res.status(403).json({ error: 'You can only book alumni from your own college.' });
        return;
      }
      if (code === 'DUPLICATE_REQUEST') {
        res.status(409).json({ error: 'You already have a pending request for this slot.' });
        return;
      }
      console.error('Failed to create appointment request:', error);
      res.status(500).json({ error: 'Unable to submit appointment request.' });
    }
  },
);

app.get('/api/appointments', requireAuth, async (req: AuthRequest, res: Response) => {
  const authUser = req.authUser!;
  try {
    const isAlumni = authUser.role === 'alumni';

    const requestRows = await db
      .select({
        id: appointmentRequests.id,
        slotId: appointmentRequests.slotId,
        studentUserId: appointmentRequests.studentUserId,
        alumniUserId: appointmentRequests.alumniUserId,
        topic: appointmentRequests.topic,
        notes: appointmentRequests.notes,
        status: appointmentRequests.status,
        createdAt: appointmentRequests.createdAt,
        slotDate: availabilitySlots.slotDate,
        startTime: availabilitySlots.startTime,
        endTime: availabilitySlots.endTime,
        counterpartName: users.fullName,
        counterpartDepartment: users.department,
        counterpartAvatar: users.avatarUrl,
      })
      .from(appointmentRequests)
      .innerJoin(availabilitySlots, eq(appointmentRequests.slotId, availabilitySlots.id))
      .innerJoin(
        users,
        isAlumni
          ? eq(appointmentRequests.studentUserId, users.id)
          : eq(appointmentRequests.alumniUserId, users.id),
      )
      .where(
        isAlumni
          ? eq(appointmentRequests.alumniUserId, authUser.id)
          : eq(appointmentRequests.studentUserId, authUser.id),
      )
      .orderBy(desc(appointmentRequests.createdAt));

    const confirmedRows = await db
      .select({
        id: confirmedAppointments.id,
        requestId: confirmedAppointments.requestId,
        slotId: confirmedAppointments.slotId,
        studentUserId: confirmedAppointments.studentUserId,
        alumniUserId: confirmedAppointments.alumniUserId,
        meetingRoomId: confirmedAppointments.meetingRoomId,
        scheduledDate: confirmedAppointments.scheduledDate,
        startTime: confirmedAppointments.startTime,
        endTime: confirmedAppointments.endTime,
        topic: confirmedAppointments.topic,
        status: confirmedAppointments.status,
        counterpartName: users.fullName,
        counterpartDepartment: users.department,
        counterpartAvatar: users.avatarUrl,
      })
      .from(confirmedAppointments)
      .innerJoin(
        users,
        isAlumni
          ? eq(confirmedAppointments.studentUserId, users.id)
          : eq(confirmedAppointments.alumniUserId, users.id),
      )
      .where(
        isAlumni
          ? eq(confirmedAppointments.alumniUserId, authUser.id)
          : eq(confirmedAppointments.studentUserId, authUser.id),
      )
      .orderBy(asc(confirmedAppointments.scheduledDate), asc(confirmedAppointments.startTime));

    const tzOffset = parseTzOffset(req.query['tzOffset']);
    const enrichedConfirmed = confirmedRows.map((c) => {
      const window = computeMeetingWindow(c.scheduledDate, c.startTime, c.endTime, tzOffset);
      return {
        ...c,
        callWindowState: c.status === 'confirmed' ? window.state : 'ended',
        canJoinVideo: c.status === 'confirmed' && window.canJoin,
      };
    });

    res.json({ requests: requestRows, confirmed: enrichedConfirmed });
  } catch (error) {
    console.error('Failed to load appointments:', error);
    res.status(500).json({ error: 'Unable to load your appointments.' });
  }
});

app.post(
  '/api/appointments/requests/:id/accept',
  requireAuth,
  requireRole('alumni'),
  async (req: AuthRequest, res: Response) => {
    const authUser = req.authUser!;
    const requestId = Number(req.params['id']);
    if (!Number.isInteger(requestId) || requestId <= 0) {
      res.status(400).json({ error: 'Invalid request ID.' });
      return;
    }

    try {
      const outcome = await db.transaction(async (tx) => {
        const [reqRow] = await tx
          .select()
          .from(appointmentRequests)
          .where(eq(appointmentRequests.id, requestId))
          .for('update');

        if (!reqRow || reqRow.alumniUserId !== authUser.id) {
          throw new Error('NOT_FOUND');
        }
        if (reqRow.status !== 'pending') {
          throw new Error('NOT_PENDING');
        }

        // Row-level lock on availability_slots prevents double booking under concurrency
        const [slot] = await tx
          .select()
          .from(availabilitySlots)
          .where(eq(availabilitySlots.id, reqRow.slotId))
          .for('update');

        if (!slot || slot.isBooked || slot.isUnavailable) {
          throw new Error('SLOT_TAKEN');
        }

        await tx
          .update(availabilitySlots)
          .set({ isBooked: true })
          .where(eq(availabilitySlots.id, slot.id));

        await tx
          .update(appointmentRequests)
          .set({ status: 'confirmed', updatedAt: new Date() })
          .where(eq(appointmentRequests.id, reqRow.id));

        // Automatically reject any competing pending requests for the same slot
        const competing = await tx
          .select()
          .from(appointmentRequests)
          .where(
            and(
              eq(appointmentRequests.slotId, slot.id),
              eq(appointmentRequests.status, 'pending'),
              ne(appointmentRequests.id, reqRow.id),
            ),
          );

        if (competing.length > 0) {
          await tx
            .update(appointmentRequests)
            .set({ status: 'rejected', updatedAt: new Date() })
            .where(
              and(
                eq(appointmentRequests.slotId, slot.id),
                eq(appointmentRequests.status, 'pending'),
                ne(appointmentRequests.id, reqRow.id),
              ),
            );
        }

        const meetingRoomId = generateMeetingRoomId();
        const [confirmed] = await tx
          .insert(confirmedAppointments)
          .values({
            requestId: reqRow.id,
            slotId: slot.id,
            studentUserId: reqRow.studentUserId,
            alumniUserId: authUser.id,
            meetingRoomId,
            scheduledDate: slot.slotDate,
            startTime: slot.startTime,
            endTime: slot.endTime,
            topic: reqRow.topic,
            status: 'confirmed',
          })
          .returning();

        // Ensure a private conversation exists between the student and alumnus
        await tx
          .insert(privateConversations)
          .values({
            studentUserId: reqRow.studentUserId,
            alumniUserId: authUser.id,
          })
          .onConflictDoNothing();

        return { confirmed, slot, reqRow, competing };
      });

      await createAndEmitNotification({
        userId: outcome.reqRow.studentUserId,
        title: 'Appointment confirmed',
        body: `${authUser.fullName} accepted your session on ${outcome.slot.slotDate} at ${outcome.slot.startTime}.`,
        type: 'appointment',
        relatedId: outcome.confirmed.id,
      });

      await createAndEmitNotification({
        userId: authUser.id,
        title: 'Session scheduled',
        body: `Slot ${outcome.slot.slotDate} at ${outcome.slot.startTime} is now booked and blocked.`,
        type: 'appointment',
        relatedId: outcome.confirmed.id,
      });

      for (const other of outcome.competing) {
        await createAndEmitNotification({
          userId: other.studentUserId,
          title: 'Slot no longer available',
          body: `The slot on ${outcome.slot.slotDate} at ${outcome.slot.startTime} was confirmed for another student.`,
          type: 'appointment',
          relatedId: other.id,
        });
      }

      emitToUser(outcome.reqRow.studentUserId, 'appointment:updated', { id: outcome.confirmed.id });
      emitToUser(authUser.id, 'appointment:updated', { id: outcome.confirmed.id });

      res.json({ appointment: outcome.confirmed });
    } catch (error) {
      const code = error instanceof Error ? error.message : '';
      if (code === 'NOT_FOUND') {
        res.status(404).json({ error: 'Appointment request not found.' });
        return;
      }
      if (code === 'NOT_PENDING') {
        res.status(409).json({ error: 'This request has already been processed.' });
        return;
      }
      if (code === 'SLOT_TAKEN') {
        res.status(409).json({ error: 'This slot is already booked or marked unavailable.' });
        return;
      }
      console.error('Failed to accept appointment request:', error);
      res.status(500).json({ error: 'Unable to confirm this appointment.' });
    }
  },
);

app.post(
  '/api/appointments/requests/:id/reject',
  requireAuth,
  requireRole('alumni'),
  async (req: AuthRequest, res: Response) => {
    const authUser = req.authUser!;
    const requestId = Number(req.params['id']);
    if (!Number.isInteger(requestId) || requestId <= 0) {
      res.status(400).json({ error: 'Invalid request ID.' });
      return;
    }

    try {
      const [reqRow] = await db
        .select()
        .from(appointmentRequests)
        .where(eq(appointmentRequests.id, requestId))
        .limit(1);

      if (!reqRow || reqRow.alumniUserId !== authUser.id) {
        res.status(404).json({ error: 'Appointment request not found.' });
        return;
      }
      if (reqRow.status !== 'pending') {
        res.status(409).json({ error: 'Only pending requests can be rejected.' });
        return;
      }

      await db
        .update(appointmentRequests)
        .set({ status: 'rejected', updatedAt: new Date() })
        .where(eq(appointmentRequests.id, requestId));

      await createAndEmitNotification({
        userId: reqRow.studentUserId,
        title: 'Appointment request declined',
        body: `${authUser.fullName} could not take your request for "${reqRow.topic}". Feel free to choose another slot.`,
        type: 'appointment',
        relatedId: requestId,
      });

      emitToUser(reqRow.studentUserId, 'appointment:updated', { requestId });
      res.json({ ok: true });
    } catch (error) {
      console.error('Failed to reject request:', error);
      res.status(500).json({ error: 'Unable to update this request.' });
    }
  },
);

app.post(
  '/api/appointments/:id/cancel',
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    const authUser = req.authUser!;
    const appointmentId = Number(req.params['id']);
    if (!Number.isInteger(appointmentId) || appointmentId <= 0) {
      res.status(400).json({ error: 'Invalid appointment ID.' });
      return;
    }

    try {
      const result = await db.transaction(async (tx) => {
        const [appt] = await tx
          .select()
          .from(confirmedAppointments)
          .where(eq(confirmedAppointments.id, appointmentId))
          .for('update');

        if (!appt) throw new Error('NOT_FOUND');
        if (appt.studentUserId !== authUser.id && appt.alumniUserId !== authUser.id) {
          throw new Error('FORBIDDEN');
        }
        if (appt.status !== 'confirmed') throw new Error('INVALID_STATE');

        await tx
          .update(confirmedAppointments)
          .set({ status: 'cancelled', updatedAt: new Date() })
          .where(eq(confirmedAppointments.id, appt.id));

        await tx
          .update(appointmentRequests)
          .set({ status: 'cancelled', updatedAt: new Date() })
          .where(eq(appointmentRequests.id, appt.requestId));

        await tx
          .update(availabilitySlots)
          .set({ isBooked: false })
          .where(eq(availabilitySlots.id, appt.slotId));

        return appt;
      });

      const counterpartId =
        result.studentUserId === authUser.id ? result.alumniUserId : result.studentUserId;

      await createAndEmitNotification({
        userId: counterpartId,
        title: 'Appointment cancelled',
        body: `${authUser.fullName} cancelled the session on ${result.scheduledDate} at ${result.startTime}.`,
        type: 'appointment',
        relatedId: result.id,
      });

      emitToUser(counterpartId, 'appointment:updated', { id: result.id });
      res.json({ ok: true });
    } catch (error) {
      const code = error instanceof Error ? error.message : '';
      if (code === 'NOT_FOUND') {
        res.status(404).json({ error: 'Appointment not found.' });
        return;
      }
      if (code === 'FORBIDDEN') {
        res.status(403).json({ error: 'Not authorized to cancel this appointment.' });
        return;
      }
      if (code === 'INVALID_STATE') {
        res.status(409).json({ error: 'Only confirmed appointments can be cancelled.' });
        return;
      }
      console.error('Failed to cancel appointment:', error);
      res.status(500).json({ error: 'Unable to cancel this appointment.' });
    }
  },
);

app.post(
  '/api/appointments/:id/complete',
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    const authUser = req.authUser!;
    const appointmentId = Number(req.params['id']);
    if (!Number.isInteger(appointmentId) || appointmentId <= 0) {
      res.status(400).json({ error: 'Invalid appointment ID.' });
      return;
    }

    try {
      const [appt] = await db
        .select()
        .from(confirmedAppointments)
        .where(eq(confirmedAppointments.id, appointmentId))
        .limit(1);

      if (!appt) {
        res.status(404).json({ error: 'Appointment not found.' });
        return;
      }
      if (appt.studentUserId !== authUser.id && appt.alumniUserId !== authUser.id) {
        res.status(403).json({ error: 'Not authorized.' });
        return;
      }

      await db.transaction(async (tx) => {
        await tx
          .update(confirmedAppointments)
          .set({ status: 'completed', updatedAt: new Date() })
          .where(eq(confirmedAppointments.id, appt.id));
        await tx
          .update(appointmentRequests)
          .set({ status: 'completed', updatedAt: new Date() })
          .where(eq(appointmentRequests.id, appt.requestId));
      });

      const counterpartId =
        appt.studentUserId === authUser.id ? appt.alumniUserId : appt.studentUserId;
      emitToUser(counterpartId, 'appointment:updated', { id: appt.id });
      res.json({ ok: true });
    } catch (error) {
      console.error('Failed to complete appointment:', error);
      res.status(500).json({ error: 'Unable to update appointment status.' });
    }
  },
);

app.post(
  '/api/appointments/:id/reschedule',
  requireAuth,
  requireRole('student'),
  async (req: AuthRequest, res: Response) => {
    const authUser = req.authUser!;
    const appointmentId = Number(req.params['id']);
    const parsed = rescheduleRequestSchema.safeParse(req.body);
    if (!Number.isInteger(appointmentId) || !parsed.success) {
      res.status(400).json({ error: 'Invalid reschedule request.' });
      return;
    }

    try {
      const outcome = await db.transaction(async (tx) => {
        const [appt] = await tx
          .select()
          .from(confirmedAppointments)
          .where(eq(confirmedAppointments.id, appointmentId))
          .for('update');

        if (!appt || appt.studentUserId !== authUser.id) {
          throw new Error('NOT_FOUND');
        }
        const [newSlot] = await tx
          .select()
          .from(availabilitySlots)
          .where(eq(availabilitySlots.id, parsed.data.newSlotId))
          .for('update');

        if (
          !newSlot ||
          newSlot.alumniUserId !== appt.alumniUserId ||
          newSlot.isBooked ||
          newSlot.isUnavailable
        ) {
          throw new Error('SLOT_UNAVAILABLE');
        }

        await tx
          .update(confirmedAppointments)
          .set({ status: 'cancelled', updatedAt: new Date() })
          .where(eq(confirmedAppointments.id, appt.id));
        await tx
          .update(appointmentRequests)
          .set({ status: 'cancelled', updatedAt: new Date() })
          .where(eq(appointmentRequests.id, appt.requestId));
        await tx
          .update(availabilitySlots)
          .set({ isBooked: false })
          .where(eq(availabilitySlots.id, appt.slotId));

        const [newReq] = await tx
          .insert(appointmentRequests)
          .values({
            slotId: newSlot.id,
            studentUserId: authUser.id,
            alumniUserId: appt.alumniUserId,
            topic: appt.topic,
            notes: parsed.data.notes || `Rescheduled from ${appt.scheduledDate} ${appt.startTime}`,
            status: 'pending',
          })
          .returning();

        return { appt, newSlot, newReq };
      });

      await createAndEmitNotification({
        userId: outcome.appt.alumniUserId,
        title: 'Reschedule requested',
        body: `${authUser.fullName} requested to move "${outcome.appt.topic}" to ${outcome.newSlot.slotDate} at ${outcome.newSlot.startTime}.`,
        type: 'appointment',
        relatedId: outcome.newReq.id,
      });

      emitToUser(outcome.appt.alumniUserId, 'appointment:updated', { requestId: outcome.newReq.id });
      res.status(201).json({ request: outcome.newReq });
    } catch (error) {
      const code = error instanceof Error ? error.message : '';
      if (code === 'NOT_FOUND') {
        res.status(404).json({ error: 'Appointment not found.' });
        return;
      }
      if (code === 'SLOT_UNAVAILABLE') {
        res.status(409).json({ error: 'The requested new slot is unavailable.' });
        return;
      }
      console.error('Failed to reschedule:', error);
      res.status(500).json({ error: 'Unable to submit reschedule request.' });
    }
  },
);

app.get(
  '/api/appointments/:id/meeting',
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    const authUser = req.authUser!;
    const appointmentId = Number(req.params['id']);
    if (!Number.isInteger(appointmentId) || appointmentId <= 0) {
      res.status(400).json({ error: 'Invalid appointment ID.' });
      return;
    }

    try {
      const [appt] = await db
        .select()
        .from(confirmedAppointments)
        .where(eq(confirmedAppointments.id, appointmentId))
        .limit(1);

      if (!appt) {
        res.status(404).json({ error: 'Appointment not found.' });
        return;
      }
      if (appt.studentUserId !== authUser.id && appt.alumniUserId !== authUser.id) {
        res.status(403).json({
          error: 'Only the two scheduled participants may access this video call.',
        });
        return;
      }
      if (appt.status !== 'confirmed') {
        res.status(409).json({ error: 'This meeting is no longer active.' });
        return;
      }

      const tzOffset = parseTzOffset(req.query['tzOffset']);
      const window = computeMeetingWindow(
        appt.scheduledDate,
        appt.startTime,
        appt.endTime,
        tzOffset,
      );
      const counterpartId =
        appt.studentUserId === authUser.id ? appt.alumniUserId : appt.studentUserId;
      const [counterpart] = await db
        .select({ fullName: users.fullName, role: users.role })
        .from(users)
        .where(eq(users.id, counterpartId))
        .limit(1);

      res.json({
        meetingRoomId: appt.meetingRoomId,
        joinUrl: `https://meet.jit.si/${encodeURIComponent(appt.meetingRoomId)}`,
        scheduledDate: appt.scheduledDate,
        startTime: appt.startTime,
        endTime: appt.endTime,
        topic: appt.topic,
        counterpartName: counterpart?.fullName ?? 'Participant',
        windowState: window.state,
        canJoin: window.canJoin,
      });
    } catch (error) {
      console.error('Failed to load meeting room:', error);
      res.status(500).json({ error: 'Unable to load meeting room.' });
    }
  },
);

// =========================================================================
// Private Conversations & Messaging (Strictly Participant-Only)
// =========================================================================
app.get('/api/conversations', requireAuth, async (req: AuthRequest, res: Response) => {
  const authUser = req.authUser!;
  const isAlumni = authUser.role === 'alumni';

  try {
    const convRows = await db
      .select({
        id: privateConversations.id,
        studentUserId: privateConversations.studentUserId,
        alumniUserId: privateConversations.alumniUserId,
        lastMessageAt: privateConversations.lastMessageAt,
        counterpartId: users.id,
        counterpartName: users.fullName,
        counterpartDepartment: users.department,
        counterpartRole: users.role,
        counterpartAvatar: users.avatarUrl,
      })
      .from(privateConversations)
      .innerJoin(
        users,
        isAlumni
          ? eq(privateConversations.studentUserId, users.id)
          : eq(privateConversations.alumniUserId, users.id),
      )
      .where(
        isAlumni
          ? eq(privateConversations.alumniUserId, authUser.id)
          : eq(privateConversations.studentUserId, authUser.id),
      )
      .orderBy(desc(privateConversations.lastMessageAt));

    const results = [];
    for (const c of convRows) {
      const [lastMsg] = await db
        .select({
          body: messages.body,
          senderUserId: messages.senderUserId,
          createdAt: messages.createdAt,
        })
        .from(messages)
        .where(eq(messages.conversationId, c.id))
        .orderBy(desc(messages.createdAt))
        .limit(1);

      const [unreadRow] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(messages)
        .where(
          and(
            eq(messages.conversationId, c.id),
            ne(messages.senderUserId, authUser.id),
            eq(messages.isRead, false),
          ),
        );

      results.push({
        ...c,
        lastMessage: lastMsg ?? null,
        unreadCount: unreadRow?.count ?? 0,
      });
    }

    res.json({ conversations: results });
  } catch (error) {
    console.error('Failed to list conversations:', error);
    res.status(500).json({ error: 'Unable to load your conversations.' });
  }
});

app.post('/api/conversations', requireAuth, async (req: AuthRequest, res: Response) => {
  const authUser = req.authUser!;
  const targetUserId = Number(req.body?.['targetUserId']);
  if (!Number.isInteger(targetUserId) || targetUserId <= 0 || targetUserId === authUser.id) {
    res.status(400).json({ error: 'Invalid connection target.' });
    return;
  }

  try {
    const [target] = await db
      .select()
      .from(users)
      .where(eq(users.id, targetUserId))
      .limit(1);

    if (!target || target.collegeId !== authUser.collegeId) {
      res.status(403).json({
        error: 'You can only message connected members from your own college.',
      });
      return;
    }
    if (target.role === authUser.role) {
      res.status(400).json({
        error: 'Conversations are strictly between a student and an alumnus.',
      });
      return;
    }

    const studentUserId = authUser.role === 'student' ? authUser.id : target.id;
    const alumniUserId = authUser.role === 'alumni' ? authUser.id : target.id;

    await db
      .insert(privateConversations)
      .values({ studentUserId, alumniUserId })
      .onConflictDoNothing();

    const [conv] = await db
      .select()
      .from(privateConversations)
      .where(
        and(
          eq(privateConversations.studentUserId, studentUserId),
          eq(privateConversations.alumniUserId, alumniUserId),
        ),
      )
      .limit(1);

    res.status(201).json({ conversation: conv });
  } catch (error) {
    console.error('Failed to create conversation:', error);
    res.status(500).json({ error: 'Unable to start conversation.' });
  }
});

app.get(
  '/api/conversations/:id/messages',
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    const authUser = req.authUser!;
    const conversationId = Number(req.params['id']);
    if (!Number.isInteger(conversationId) || conversationId <= 0) {
      res.status(400).json({ error: 'Invalid conversation ID.' });
      return;
    }

    try {
      const [conv] = await db
        .select()
        .from(privateConversations)
        .where(eq(privateConversations.id, conversationId))
        .limit(1);

      if (!conv) {
        res.status(404).json({ error: 'Conversation not found.' });
        return;
      }
      if (conv.studentUserId !== authUser.id && conv.alumniUserId !== authUser.id) {
        res.status(403).json({ error: 'Access to this private conversation is restricted.' });
        return;
      }

      const rows = await db
        .select({
          id: messages.id,
          conversationId: messages.conversationId,
          senderUserId: messages.senderUserId,
          body: messages.body,
          isRead: messages.isRead,
          createdAt: messages.createdAt,
        })
        .from(messages)
        .where(eq(messages.conversationId, conversationId))
        .orderBy(asc(messages.createdAt));

      // Mark incoming messages as read
      await db
        .update(messages)
        .set({ isRead: true })
        .where(
          and(
            eq(messages.conversationId, conversationId),
            ne(messages.senderUserId, authUser.id),
            eq(messages.isRead, false),
          ),
        );

      res.json({ messages: rows });
    } catch (error) {
      console.error('Failed to load messages:', error);
      res.status(500).json({ error: 'Unable to load conversation messages.' });
    }
  },
);

app.post(
  '/api/conversations/:id/messages',
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    const authUser = req.authUser!;
    const conversationId = Number(req.params['id']);
    if (!Number.isInteger(conversationId) || conversationId <= 0) {
      res.status(400).json({ error: 'Invalid conversation ID.' });
      return;
    }

    const parsed = sendMessageSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Message cannot be empty.' });
      return;
    }

    try {
      const [conv] = await db
        .select()
        .from(privateConversations)
        .where(eq(privateConversations.id, conversationId))
        .limit(1);

      if (!conv) {
        res.status(404).json({ error: 'Conversation not found.' });
        return;
      }
      if (conv.studentUserId !== authUser.id && conv.alumniUserId !== authUser.id) {
        res.status(403).json({ error: 'Access to this private conversation is restricted.' });
        return;
      }

      const [created] = await db.transaction(async (tx) => {
        const [msg] = await tx
          .insert(messages)
          .values({
            conversationId,
            senderUserId: authUser.id,
            body: parsed.data.body,
            isRead: false,
          })
          .returning();

        await tx
          .update(privateConversations)
          .set({ lastMessageAt: new Date() })
          .where(eq(privateConversations.id, conversationId));

        return [msg];
      });

      const recipientId =
        conv.studentUserId === authUser.id ? conv.alumniUserId : conv.studentUserId;

      io.to(`conv:${conversationId}`).emit('message:new', created);
      emitToUser(recipientId, 'message:new', created);

      await createAndEmitNotification({
        userId: recipientId,
        title: `New message from ${authUser.fullName}`,
        body:
          parsed.data.body.length > 90
            ? `${parsed.data.body.slice(0, 90)}…`
            : parsed.data.body,
        type: 'message',
        relatedId: conversationId,
      });

      res.status(201).json({ message: created });
    } catch (error) {
      console.error('Failed to send message:', error);
      res.status(500).json({ error: 'Unable to send message.' });
    }
  },
);

// =========================================================================
// Notifications
// =========================================================================
app.get('/api/notifications', requireAuth, async (req: AuthRequest, res: Response) => {
  const authUser = req.authUser!;
  try {
    const rows = await db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, authUser.id))
      .orderBy(desc(notifications.createdAt))
      .limit(30);
    res.json({ notifications: rows });
  } catch (error) {
    console.error('Failed to load notifications:', error);
    res.status(500).json({ error: 'Unable to load notifications.' });
  }
});

app.post('/api/notifications/read-all', requireAuth, async (req: AuthRequest, res: Response) => {
  const authUser = req.authUser!;
  try {
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(eq(notifications.userId, authUser.id));
    res.json({ ok: true });
  } catch (error) {
    console.error('Failed to mark notifications read:', error);
    res.status(500).json({ error: 'Unable to update notifications.' });
  }
});

// Ensure unmatched /api routes and API errors always return JSON
app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
  if (!req.path.startsWith('/api')) {
    next(err);
    return;
  }
  const syntaxErr = err as { type?: string; status?: number };
  if (syntaxErr?.type === 'entity.parse.failed') {
    res.status(400).json({ error: 'Invalid JSON request body.' });
    return;
  }
  console.error('Unhandled API error:', err);
  if (!res.headersSent) {
    res.status(syntaxErr?.status && syntaxErr.status >= 400 && syntaxErr.status < 600 ? syntaxErr.status : 500).json({
      error: 'An unexpected server error occurred. Please try again.',
    });
  }
});

// =========================================================================
// Vite Dev Middleware / Production Static Fallback
// =========================================================================
async function bootstrap() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Alcon Wide server running on http://0.0.0.0:${PORT}`);
  });
}

bootstrap().catch((error) => {
  console.error('Fatal server startup error:', error);
  process.exit(1);
});
