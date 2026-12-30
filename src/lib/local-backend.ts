import type {
  AlumnusSummary,
  AppointmentRequestItem,
  AppointmentStatus,
  AuthUser,
  CareerMilestone,
  ChatMessage,
  CollegeOption,
  ConfirmedAppointmentItem,
  NotificationItem,
  UserRole,
} from '../types.ts';

const DB_KEY = 'alconwide_local_db_v1';
const SESSION_KEY = 'alconwide_local_session_v1';

interface StoredUser {
  id: number;
  uid: string | null;
  email: string;
  passwordHash: string | null;
  fullName: string;
  role: UserRole;
  collegeId: number;
  department: string;
  graduationYear: number;
  avatarUrl: string | null;
  collegeEmailVerified: boolean;
}

interface StoredAlumniProfile {
  id: number;
  userId: number;
  collegeId: number;
  department: string;
  graduationBatch: number;
  currentCompany: string;
  currentJobRole: string;
  yearsExperience: number;
  salaryPackage: string | null;
  shareSalary: boolean;
  bio: string;
  linkedinUrl: string | null;
  avatarUrl: string | null;
  isFeatured: boolean;
  successStory: string | null;
  skills: string[];
  milestones: CareerMilestone[];
}

interface StoredStudentProfile {
  id: number;
  userId: number;
  collegeId: number;
  department: string;
  graduationYear: number;
  bio: string;
  careerInterests: string;
  linkedinUrl: string | null;
  avatarUrl: string | null;
}

interface StoredSlot {
  id: number;
  alumniUserId: number;
  slotDate: string;
  startTime: string;
  endTime: string;
  isBooked: boolean;
  isUnavailable: boolean;
}

interface StoredRequest {
  id: number;
  slotId: number;
  studentUserId: number;
  alumniUserId: number;
  topic: string;
  notes: string;
  status: AppointmentStatus;
  createdAt: string;
}

interface StoredAppointment {
  id: number;
  requestId: number;
  slotId: number;
  studentUserId: number;
  alumniUserId: number;
  meetingRoomId: string;
  scheduledDate: string;
  startTime: string;
  endTime: string;
  topic: string;
  status: AppointmentStatus;
}

interface StoredConversation {
  id: number;
  studentUserId: number;
  alumniUserId: number;
  createdAt: string;
  lastMessageAt: string;
}

interface StoredContactMessage {
  id: number;
  name: string;
  email: string;
  subject: string;
  message: string;
  createdAt: string;
}

interface LocalDb {
  nextId: number;
  colleges: CollegeOption[];
  users: StoredUser[];
  alumniProfiles: StoredAlumniProfile[];
  studentProfiles: StoredStudentProfile[];
  slots: StoredSlot[];
  requests: StoredRequest[];
  appointments: StoredAppointment[];
  conversations: StoredConversation[];
  messages: ChatMessage[];
  notifications: NotificationItem[];
  contactMessages: StoredContactMessage[];
}

// Minimal Socket-compatible event emitter so AuthContext, ConnectionsPage,
// and AppointmentsPage update instantaneously without any backend server.
type Listener = (payload: unknown) => void;
class LocalEventBus {
  private listeners = new Map<string, Set<Listener>>();

  on(event: string, fn: Listener) {
    const set = this.listeners.get(event) ?? new Set<Listener>();
    set.add(fn);
    this.listeners.set(event, set);
  }

  off(event: string, fn: Listener) {
    this.listeners.get(event)?.delete(fn);
  }

  emit(event: string, payload?: unknown) {
    const set = this.listeners.get(event);
    if (!set) return;
    for (const fn of set) {
      fn(payload);
    }
  }
}

export const localEvents = new LocalEventBus();

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === DB_KEY) {
      localEvents.emit('appointment:updated');
      localEvents.emit('notification:new');
    }
  });
}

export class LocalApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

function futureDateIso(daysAhead: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function buildInitialDb(): LocalDb {
  let id = 1;
  const uid = () => id++;

  const colleges: CollegeOption[] = [
    { id: 1, name: 'Alcon Institute of Technology', city: 'Bengaluru', domain: 'alcon.edu' },
    { id: 2, name: 'St. Claire School of Engineering', city: 'Pune', domain: 'stclaire.edu' },
    { id: 3, name: 'Westbridge College of Arts & Science', city: 'Chennai', domain: 'westbridge.edu' },
    { id: 4, name: 'K.S.R College of Engineering', city: 'Tiruchengode', domain: 'ksrce.ac.in' },
  ];

  const users: StoredUser[] = [];
  const alumniProfiles: StoredAlumniProfile[] = [];
  const slots: StoredSlot[] = [];

  const addAlumni = (cfg: {
    collegeId: number;
    fullName: string;
    email: string;
    department: string;
    graduationBatch: number;
    currentCompany: string;
    currentJobRole: string;
    yearsExperience: number;
    salaryPackage: string | null;
    shareSalary: boolean;
    bio: string;
    linkedinUrl?: string;
    avatarUrl: string | null;
    isFeatured: boolean;
    successStory: string | null;
    skills: string[];
    milestones: CareerMilestone[];
    slotTimes: Array<{ dayOffset: number; startTime: string; endTime: string }>;
  }) => {
    const userId = uid();
    users.push({
      id: userId,
      uid: null,
      email: cfg.email,
      passwordHash: null,
      fullName: cfg.fullName,
      role: 'alumni',
      collegeId: cfg.collegeId,
      department: cfg.department,
      graduationYear: cfg.graduationBatch,
      avatarUrl: cfg.avatarUrl,
      collegeEmailVerified: true,
    });
    alumniProfiles.push({
      id: uid(),
      userId,
      collegeId: cfg.collegeId,
      department: cfg.department,
      graduationBatch: cfg.graduationBatch,
      currentCompany: cfg.currentCompany,
      currentJobRole: cfg.currentJobRole,
      yearsExperience: cfg.yearsExperience,
      salaryPackage: cfg.salaryPackage,
      shareSalary: cfg.shareSalary,
      bio: cfg.bio,
      linkedinUrl: cfg.linkedinUrl ?? null,
      avatarUrl: cfg.avatarUrl,
      isFeatured: cfg.isFeatured,
      successStory: cfg.successStory,
      skills: cfg.skills,
      milestones: cfg.milestones.map((m) => ({ ...m, id: uid() })),
    });
    for (const s of cfg.slotTimes) {
      slots.push({
        id: uid(),
        alumniUserId: userId,
        slotDate: futureDateIso(s.dayOffset),
        startTime: s.startTime,
        endTime: s.endTime,
        isBooked: false,
        isUnavailable: false,
      });
    }
  };

  // Alcon Institute of Technology mentors
  addAlumni({
    collegeId: 1,
    fullName: 'Ananya Patel',
    email: 'ananya.patel@alcon.edu',
    department: 'Computer Science',
    graduationBatch: 2016,
    currentCompany: 'Stripe',
    currentJobRole: 'Staff Software Engineer',
    yearsExperience: 9,
    salaryPackage: '$245,000 / yr',
    shareSalary: true,
    bio: 'I lead payment reliability systems at Stripe and enjoy helping undergraduates navigate system design interviews, internships, and early-career engineering growth.',
    linkedinUrl: 'https://www.linkedin.com',
    avatarUrl: '/src/assets/images/alumni_ananya_patel_1798610390225.jpg',
    isFeatured: true,
    successStory:
      'After three mentorship calls reviewing distributed systems fundamentals with Ananya, I secured a summer internship that converted into a full-time backend offer.',
    skills: ['System Design', 'Distributed Systems', 'Go', 'Backend Architecture', 'Career Transitions'],
    milestones: [
      { year: '2016', title: 'B.Tech in Computer Science', organization: 'Alcon Institute of Technology', description: 'Graduated with honours; led the Systems Research Society.' },
      { year: '2016', title: 'Software Engineer', organization: 'Atlassian', description: 'Built core issue-tracking APIs serving 100k+ workspaces.' },
      { year: '2019', title: 'Senior Software Engineer', organization: 'Datadog', description: 'Designed high-throughput log ingestion pipelines.' },
      { year: '2022', title: 'Staff Software Engineer', organization: 'Stripe', description: 'Leading global ledger reliability and cross-region resilience.' },
    ],
    slotTimes: [
      { dayOffset: 0, startTime: '10:00', endTime: '10:45' },
      { dayOffset: 1, startTime: '16:00', endTime: '16:45' },
      { dayOffset: 3, startTime: '11:00', endTime: '11:45' },
    ],
  });

  addAlumni({
    collegeId: 1,
    fullName: 'Marcus Chen',
    email: 'marcus.chen@alcon.edu',
    department: 'Electronics & Communication',
    graduationBatch: 2014,
    currentCompany: 'Notion',
    currentJobRole: 'Director of Product',
    yearsExperience: 11,
    salaryPackage: null,
    shareSalary: false,
    bio: 'Transitioned from embedded engineering to product management. Happy to mentor students exploring product strategy, case studies, and moving from engineering to PM roles.',
    linkedinUrl: 'https://www.linkedin.com',
    avatarUrl: '/src/assets/images/alumni_marcus_chen_1798610391514.jpg',
    isFeatured: true,
    successStory:
      'Marcus helped me reframe my robotics capstone into a compelling product portfolio. Within two months I landed my first Associate Product Manager role.',
    skills: ['Product Strategy', 'Roadmapping', 'User Research', 'Engineering to PM', 'Interview Prep'],
    milestones: [
      { year: '2014', title: 'B.Tech in Electronics & Communication', organization: 'Alcon Institute of Technology', description: 'Captain of the Robotics & Embedded Design lab.' },
      { year: '2014', title: 'Hardware Systems Analyst', organization: 'Qualcomm', description: 'Collaborated across firmware and mobile platform teams.' },
      { year: '2017', title: 'Product Manager', organization: 'Slack', description: 'Owned enterprise workflow builder adoption.' },
      { year: '2022', title: 'Director of Product', organization: 'Notion', description: 'Directing collaborative knowledge workspace experiences.' },
    ],
    slotTimes: [
      { dayOffset: 1, startTime: '14:00', endTime: '14:45' },
      { dayOffset: 2, startTime: '18:00', endTime: '18:45' },
      { dayOffset: 4, startTime: '10:30', endTime: '11:15' },
    ],
  });

  addAlumni({
    collegeId: 1,
    fullName: 'Priya Nair',
    email: 'priya.nair@alcon.edu',
    department: 'Data Science',
    graduationBatch: 2018,
    currentCompany: 'Spotify',
    currentJobRole: 'Principal Data Scientist',
    yearsExperience: 7,
    salaryPackage: '$210,000 / yr',
    shareSalary: true,
    bio: 'Specializing in recommendation modeling, experimentation, and causal inference. I mentor students applying for ML fellowships, graduate studies, and applied science roles.',
    linkedinUrl: 'https://www.linkedin.com',
    avatarUrl: '/src/assets/images/alumni_priya_nair_1798610393635.jpg',
    isFeatured: true,
    successStory:
      'Priya walked me through real-world A/B testing pitfalls and critiqued my thesis draft. That guidance gave me the clarity to clear my final data science panel.',
    skills: ['Machine Learning', 'Python', 'Experimentation', 'Causal Inference', 'Grad School Prep'],
    milestones: [
      { year: '2018', title: 'B.Tech in Data Science', organization: 'Alcon Institute of Technology', description: 'Published undergraduate paper on graph recommendations.' },
      { year: '2018', title: 'Data Scientist', organization: 'Uber', description: 'Improved marketplace pricing and ETA estimation models.' },
      { year: '2021', title: 'Senior Data Scientist', organization: 'Airbnb', description: 'Led search ranking experiments across Europe and APAC.' },
      { year: '2024', title: 'Principal Data Scientist', organization: 'Spotify', description: 'Guiding discovery personalization for global listeners.' },
    ],
    slotTimes: [
      { dayOffset: 1, startTime: '11:00', endTime: '11:45' },
      { dayOffset: 3, startTime: '17:00', endTime: '17:45' },
    ],
  });

  addAlumni({
    collegeId: 1,
    fullName: 'David Okafor',
    email: 'david.okafor@alcon.edu',
    department: 'Information Technology',
    graduationBatch: 2015,
    currentCompany: 'Shopify',
    currentJobRole: 'Engineering Manager',
    yearsExperience: 10,
    salaryPackage: '$228,000 / yr',
    shareSalary: true,
    bio: 'I hire and grow full-stack and platform engineering teams. Let us talk about practical resumes, open-source contributions, negotiation, and building resilient habits early.',
    linkedinUrl: 'https://www.linkedin.com',
    avatarUrl: '/src/assets/images/alumni_david_okafor_1798610392483.jpg',
    isFeatured: true,
    successStory:
      'Talking with David before my final round changed how I negotiated my first offer and gave me lasting confidence stepping into a global engineering team.',
    skills: ['Engineering Leadership', 'Full-Stack Web', 'Ruby & TypeScript', 'Resume Review', 'Negotiation'],
    milestones: [
      { year: '2015', title: 'B.Tech in Information Technology', organization: 'Alcon Institute of Technology', description: 'Organised the annual Alcon Open Source Sprint.' },
      { year: '2015', title: 'Full-Stack Developer', organization: 'GitLab', description: 'Shipped CI/CD visibility tooling for enterprise teams.' },
      { year: '2019', title: 'Tech Lead', organization: 'Linear', description: 'Architected real-time sync engine foundations.' },
      { year: '2022', title: 'Engineering Manager', organization: 'Shopify', description: 'Supporting merchant checkout performance across three squads.' },
    ],
    slotTimes: [
      { dayOffset: 2, startTime: '15:00', endTime: '15:45' },
      { dayOffset: 4, startTime: '19:00', endTime: '19:45' },
    ],
  });

  addAlumni({
    collegeId: 1,
    fullName: 'Kavya Reddy',
    email: 'kavya.reddy@alcon.edu',
    department: 'Mechanical Engineering',
    graduationBatch: 2017,
    currentCompany: 'Rivian',
    currentJobRole: 'Senior Thermal Engineer',
    yearsExperience: 8,
    salaryPackage: null,
    shareSalary: false,
    bio: 'Working on EV battery thermal architecture. Happy to connect with mechanical and automotive students curious about electric vehicles and hardware simulation.',
    avatarUrl: null,
    isFeatured: false,
    successStory: null,
    skills: ['CAD & CFD', 'Thermal Design', 'EV Systems', 'Hardware Prototyping'],
    milestones: [
      { year: '2017', title: 'B.Tech in Mechanical Engineering', organization: 'Alcon Institute of Technology', description: 'Led Formula Student electric powertrain team.' },
      { year: '2021', title: 'Senior Thermal Engineer', organization: 'Rivian', description: 'Battery cooling architecture for R1 and R2 platforms.' },
    ],
    slotTimes: [{ dayOffset: 3, startTime: '10:00', endTime: '10:45' }],
  });

  addAlumni({
    collegeId: 1,
    fullName: 'Rohan Mehta',
    email: 'rohan.mehta@alcon.edu',
    department: 'Computer Science',
    graduationBatch: 2019,
    currentCompany: 'Cloudflare',
    currentJobRole: 'Security Engineer',
    yearsExperience: 6,
    salaryPackage: '$185,000 / yr',
    shareSalary: true,
    bio: 'Focused on zero-trust networking, cryptography, and cloud infrastructure security. Open to chatting with students preparing for security engineering roles.',
    avatarUrl: null,
    isFeatured: false,
    successStory: null,
    skills: ['Cybersecurity', 'Rust', 'Cloud Networking', 'Zero Trust'],
    milestones: [
      { year: '2019', title: 'B.Tech in Computer Science', organization: 'Alcon Institute of Technology', description: 'Founded the campus CTF and security study circle.' },
      { year: '2022', title: 'Security Engineer', organization: 'Cloudflare', description: 'Building edge DDoS and TLS inspection systems.' },
    ],
    slotTimes: [{ dayOffset: 2, startTime: '11:30', endTime: '12:15' }],
  });

  // K.S.R College of Engineering mentors
  addAlumni({
    collegeId: 4,
    fullName: 'Karthik Subramanian',
    email: 'karthik.subramanian@ksrce.ac.in',
    department: 'Computer Science and Engineering',
    graduationBatch: 2017,
    currentCompany: 'Zoho',
    currentJobRole: 'Senior Member Technical Staff',
    yearsExperience: 8,
    salaryPackage: '22 LPA',
    shareSalary: true,
    bio: 'I started my engineering career right from K.S.R College of Engineering campus placements and now build distributed collaboration software at Zoho. Happy to guide students on DSA, backend architecture, and placement prep.',
    linkedinUrl: 'https://www.linkedin.com',
    avatarUrl: null,
    isFeatured: true,
    successStory:
      'Karthik broke down product-company coding rounds into a clear six-week plan. His mock interviews helped me clear Zoho right during my final year at K.S.R College of Engineering.',
    skills: ['Java', 'Distributed Systems', 'Data Structures', 'SQL', 'Placement Prep'],
    milestones: [
      { year: '2017', title: 'B.E. in Computer Science and Engineering', organization: 'K.S.R College of Engineering', description: 'Placement coordinator and coding club lead in Tiruchengode.' },
      { year: '2017', title: 'Member Technical Staff', organization: 'Zoho', description: 'Built real-time messaging APIs and notification services.' },
      { year: '2021', title: 'Senior Member Technical Staff', organization: 'Zoho', description: 'Leading backend reliability and search indexing teams.' },
    ],
    slotTimes: [
      { dayOffset: 0, startTime: '18:00', endTime: '18:45' },
      { dayOffset: 1, startTime: '19:00', endTime: '19:45' },
      { dayOffset: 2, startTime: '11:00', endTime: '11:45' },
    ],
  });

  addAlumni({
    collegeId: 4,
    fullName: 'Divya Krishnan',
    email: 'divya.krishnan@ksrce.ac.in',
    department: 'Electronics and Communication',
    graduationBatch: 2018,
    currentCompany: 'Freshworks',
    currentJobRole: 'Senior Product Manager',
    yearsExperience: 7,
    salaryPackage: null,
    shareSalary: false,
    bio: 'Moved from ECE at KSRCE into SaaS product management in Chennai. I love helping students transition into product roles, structure case studies, and build confidence for interviews.',
    linkedinUrl: 'https://www.linkedin.com',
    avatarUrl: null,
    isFeatured: false,
    successStory: null,
    skills: ['Product Management', 'SaaS Growth', 'UX Research', 'Resume Review', 'Career Transitions'],
    milestones: [
      { year: '2018', title: 'B.E. in Electronics and Communication', organization: 'K.S.R College of Engineering', description: 'Presented final-year IoT capstone at regional innovation expo.' },
      { year: '2019', title: 'Business Analyst', organization: 'Freshworks', description: 'Analysed enterprise onboarding funnels across APAC.' },
      { year: '2023', title: 'Senior Product Manager', organization: 'Freshworks', description: 'Owning customer service workflow automation.' },
    ],
    slotTimes: [
      { dayOffset: 1, startTime: '17:00', endTime: '17:45' },
      { dayOffset: 3, startTime: '18:30', endTime: '19:15' },
    ],
  });

  addAlumni({
    collegeId: 4,
    fullName: 'Aravind Vel',
    email: 'aravind.vel@ksrce.ac.in',
    department: 'Information Technology',
    graduationBatch: 2019,
    currentCompany: 'Amazon',
    currentJobRole: 'Software Development Engineer II',
    yearsExperience: 6,
    salaryPackage: '34 LPA',
    shareSalary: true,
    bio: 'Working on scalable cloud fulfillment services at Amazon. Reach out for mock system design calls, off-campus application strategies, or guidance on building strong side projects.',
    linkedinUrl: 'https://www.linkedin.com',
    avatarUrl: null,
    isFeatured: false,
    successStory: null,
    skills: ['AWS', 'TypeScript', 'Node.js', 'System Design', 'Interview Prep'],
    milestones: [
      { year: '2019', title: 'B.Tech in Information Technology', organization: 'K.S.R College of Engineering', description: 'Winner of Smart India Hackathon finalist round.' },
      { year: '2020', title: 'Software Engineer', organization: 'PayPal', description: 'Built checkout API monitoring pipelines.' },
      { year: '2023', title: 'SDE II', organization: 'Amazon', description: 'Designing high-availability warehouse routing services.' },
    ],
    slotTimes: [
      { dayOffset: 2, startTime: '19:30', endTime: '20:15' },
      { dayOffset: 4, startTime: '17:30', endTime: '18:15' },
    ],
  });

  // St. Claire School of Engineering mentor
  addAlumni({
    collegeId: 2,
    fullName: 'Elena Fernandes',
    email: 'elena.fernandes@stclaire.edu',
    department: 'Computer Science',
    graduationBatch: 2016,
    currentCompany: 'Adobe',
    currentJobRole: 'Principal Frontend Engineer',
    yearsExperience: 9,
    salaryPackage: null,
    shareSalary: false,
    bio: 'Building accessible creative web tools at Adobe.',
    avatarUrl: null,
    isFeatured: false,
    successStory: null,
    skills: ['React', 'Accessibility', 'TypeScript'],
    milestones: [
      { year: '2016', title: 'B.E. Computer Science', organization: 'St. Claire School of Engineering', description: 'Honours graduate.' },
    ],
    slotTimes: [{ dayOffset: 2, startTime: '14:00', endTime: '14:45' }],
  });

  return {
    nextId: id,
    colleges,
    users,
    alumniProfiles,
    studentProfiles: [],
    slots,
    requests: [],
    appointments: [],
    conversations: [],
    messages: [],
    notifications: [],
    contactMessages: [],
  };
}

function readDb(): LocalDb {
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as LocalDb;
      if (parsed && Array.isArray(parsed.colleges) && Array.isArray(parsed.users)) {
        return parsed;
      }
    }
  } catch {
    // Re-seed if storage was corrupted
  }
  const initial = buildInitialDb();
  writeDb(initial);
  return initial;
}

function writeDb(db: LocalDb) {
  localStorage.setItem(DB_KEY, JSON.stringify(db));
}

function allocId(db: LocalDb): number {
  return db.nextId++;
}

async function hashPasswordLocal(password: string, saltHex?: string): Promise<string> {
  const bytes = new Uint8Array(12);
  if (!saltHex) {
    crypto.getRandomValues(bytes);
  }
  const salt = saltHex ?? Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('');
  const data = new TextEncoder().encode(`${salt}:${password}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  const hashHex = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `${salt}:${hashHex}`;
}

async function verifyPasswordLocal(password: string, stored: string | null): Promise<boolean> {
  if (!stored) return false;
  const [salt] = stored.split(':');
  if (!salt) return false;
  const computed = await hashPasswordLocal(password, salt);
  return computed === stored;
}

function getSessionUserId(): number | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { userId?: number };
    return typeof parsed.userId === 'number' ? parsed.userId : null;
  } catch {
    return null;
  }
}

function setSessionUserId(userId: number | null) {
  if (userId === null) {
    localStorage.removeItem(SESSION_KEY);
  } else {
    localStorage.setItem(SESSION_KEY, JSON.stringify({ userId }));
  }
}

function toAuthUser(db: LocalDb, user: StoredUser): AuthUser {
  const college = db.colleges.find((c) => c.id === user.collegeId);
  return {
    id: user.id,
    uid: user.uid,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    collegeId: user.collegeId,
    collegeName: college?.name ?? 'Unknown College',
    department: user.department,
    graduationYear: user.graduationYear,
    avatarUrl: user.avatarUrl,
    collegeEmailVerified: user.collegeEmailVerified,
  };
}

function requireUser(db: LocalDb): StoredUser {
  const uid = getSessionUserId();
  const user = uid !== null ? db.users.find((u) => u.id === uid) : undefined;
  if (!user) throw new LocalApiError('Please sign in to continue.', 401);
  return user;
}

function normalizeCollegeName(name: string): string {
  return name.replace(/\s+/g, ' ').trim();
}

function normalizeDomain(email: string): string {
  const idx = email.lastIndexOf('@');
  return idx === -1 ? '' : email.slice(idx + 1).trim().toLowerCase();
}

function resolveOrCreateCollege(db: LocalDb, collegeName: string, email: string) {
  const normalized = normalizeCollegeName(collegeName);
  const emailDomain = normalizeDomain(email);
  const existing = db.colleges.find(
    (c) => normalizeCollegeName(c.name).toLowerCase() === normalized.toLowerCase(),
  );
  if (existing) {
    const verified = Boolean(existing.domain && emailDomain && emailDomain === existing.domain.toLowerCase());
    return { college: existing, verified };
  }
  const isAcademic = /\.(edu|ac\.[a-z]{2}|edu\.[a-z]{2})$/i.test(emailDomain);
  const created: CollegeOption = {
    id: allocId(db),
    name: normalized,
    city: null,
    domain: isAcademic ? emailDomain : null,
  };
  db.colleges.push(created);
  return { college: created, verified: isAcademic };
}

function computeMeetingWindow(
  scheduledDate: string,
  startTime: string,
  endTime: string,
  tzOffsetMinutes = 0,
): { state: 'active' | 'upcoming' | 'ended'; canJoin: boolean } {
  const dp = scheduledDate.split('-').map(Number);
  const sp = startTime.split(':').map(Number);
  const ep = endTime.split(':').map(Number);
  if (dp.length !== 3 || sp.length < 2 || ep.length < 2) {
    return { state: 'upcoming', canJoin: false };
  }
  const clamped = Math.max(-840, Math.min(840, Math.round(tzOffsetMinutes)));
  const startMs = Date.UTC(dp[0], dp[1] - 1, dp[2], sp[0], sp[1]) + clamped * 60_000;
  const endMs = Date.UTC(dp[0], dp[1] - 1, dp[2], ep[0], ep[1]) + clamped * 60_000;
  const now = Date.now();
  if (now >= startMs - 15 * 60_000 && now <= endMs + 30 * 60_000) {
    return { state: 'active', canJoin: true };
  }
  if (now < startMs - 15 * 60_000) return { state: 'upcoming', canJoin: false };
  return { state: 'ended', canJoin: false };
}

function addNotification(
  db: LocalDb,
  userId: number,
  title: string,
  body: string,
  type: 'appointment' | 'message' | 'system',
  relatedId?: number,
) {
  const item: NotificationItem = {
    id: allocId(db),
    userId,
    title,
    body,
    type,
    relatedId: relatedId ?? null,
    isRead: false,
    createdAt: new Date().toISOString(),
  };
  db.notifications.unshift(item);
  return item;
}

function decodeJwtClaims(token: string): { sub?: string; email?: string; name?: string } | null {
  try {
    const parts = token.split('.');
    if (parts.length < 2) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = atob(base64);
    const data = JSON.parse(json) as { user_id?: string; sub?: string; email?: string; name?: string };
    return {
      sub: data.user_id || data.sub,
      email: data.email,
      name: data.name,
    };
  } catch {
    return null;
  }
}

function isValidUrl(val: string | null | undefined): boolean {
  if (!val) return true;
  try {
    const u = new URL(val);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

function buildAlumnusSummary(db: LocalDb, profile: StoredAlumniProfile): AlumnusSummary {
  const user = db.users.find((u) => u.id === profile.userId)!;
  const college = db.colleges.find((c) => c.id === profile.collegeId);
  const today = futureDateIso(0);
  const openSlotsCount = db.slots.filter(
    (s) => s.alumniUserId === profile.userId && !s.isBooked && !s.isUnavailable && s.slotDate >= today,
  ).length;
  return {
    userId: profile.userId,
    fullName: user.fullName,
    collegeName: college?.name ?? '',
    department: profile.department,
    graduationBatch: profile.graduationBatch,
    currentCompany: profile.currentCompany,
    currentJobRole: profile.currentJobRole,
    yearsExperience: profile.yearsExperience,
    salaryPackage: profile.shareSalary ? profile.salaryPackage : null,
    bio: profile.bio,
    linkedinUrl: profile.linkedinUrl,
    avatarUrl: profile.avatarUrl,
    skills: profile.skills,
    successStory: profile.successStory,
    milestones: profile.milestones,
    openSlotsCount,
  };
}

function parseBody(options: RequestInit): Record<string, unknown> {
  if (typeof options.body !== 'string') return {};
  try {
    const parsed = JSON.parse(options.body);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
  } catch {
    throw new LocalApiError('Invalid JSON request body.', 400);
  }
}

function randomRoomId(): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return `AlconWide-${Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('')}`;
}

export async function handleLocalApiRequest<T>(
  rawPath: string,
  options: RequestInit = {},
  overrideToken?: string,
): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const url = new URL(rawPath, 'https://alconwide.local');
  const pathname = url.pathname;
  const db = readDb();

  // Health
  if (pathname === '/api/health' && method === 'GET') {
    return { ok: true, db: 'connected', configured: true, mode: 'local' } as T;
  }

  // Public showcase
  if (pathname === '/api/public/showcase' && method === 'GET') {
    const sessionUid = getSessionUserId();
    const currentUser = sessionUid !== null ? db.users.find((u) => u.id === sessionUid) : undefined;
    const scopedCollegeId = currentUser?.collegeId ?? null;
    const scopedCollegeName = scopedCollegeId
      ? (db.colleges.find((c) => c.id === scopedCollegeId)?.name ?? null)
      : null;

    const matchingProfiles = db.alumniProfiles.filter((p) =>
      scopedCollegeId !== null ? p.collegeId === scopedCollegeId : p.isFeatured,
    );
    matchingProfiles.sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured) || a.id - b.id);
    const featuredAlumni = matchingProfiles.slice(0, 4).map((p) => buildAlumnusSummary(db, p));

    const today = futureDateIso(0);
    const alumniCount = db.alumniProfiles.filter((p) =>
      scopedCollegeId !== null ? p.collegeId === scopedCollegeId : true,
    ).length;
    const openSlotsCount = db.slots.filter((s) => {
      if (s.isBooked || s.isUnavailable || s.slotDate < today) return false;
      if (scopedCollegeId === null) return true;
      const u = db.users.find((x) => x.id === s.alumniUserId);
      return u?.collegeId === scopedCollegeId;
    }).length;

    return {
      colleges: db.colleges,
      scopedCollegeName,
      featuredAlumni,
      counts: {
        alumniCount,
        collegeCount: db.colleges.length,
        openSlotsCount,
      },
    } as T;
  }

  // Public contact form
  if (pathname === '/api/public/contact' && method === 'POST') {
    const body = parseBody(options);
    const name = String(body['name'] ?? '').trim();
    const email = String(body['email'] ?? '').trim();
    const subject = String(body['subject'] ?? '').trim();
    const message = String(body['message'] ?? '').trim();
    if (name.length < 2) throw new LocalApiError('Please enter your name', 400);
    if (!email.includes('@')) throw new LocalApiError('Please enter a valid email address', 400);
    if (subject.length < 2) throw new LocalApiError('Please enter a subject', 400);
    if (message.length < 10) throw new LocalApiError('Message must be at least 10 characters', 400);

    db.contactMessages.push({
      id: allocId(db),
      name,
      email,
      subject,
      message,
      createdAt: new Date().toISOString(),
    });
    writeDb(db);
    return { ok: true, message: 'Thank you for reaching out. Our team will respond soon.' } as T;
  }

  // Register partner college
  if (pathname === '/api/public/colleges' && method === 'POST') {
    const body = parseBody(options);
    const name = normalizeCollegeName(String(body['name'] ?? ''));
    const city = body['city'] ? normalizeCollegeName(String(body['city'])) : null;
    const rawDomain = body['domain'] ? String(body['domain']).trim().replace(/^@/, '').toLowerCase() : null;
    if (name.length < 3) throw new LocalApiError('Enter the official college name', 400);
    if (rawDomain && !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(rawDomain)) {
      throw new LocalApiError('Enter a valid domain such as ksrce.ac.in', 400);
    }
    const existing = db.colleges.find(
      (c) => normalizeCollegeName(c.name).toLowerCase() === name.toLowerCase(),
    );
    if (existing) {
      throw new LocalApiError(`${existing.name} is already a registered partner college.`, 409);
    }
    const created: CollegeOption = {
      id: allocId(db),
      name,
      city: city || null,
      domain: rawDomain || null,
    };
    db.colleges.push(created);
    writeDb(db);
    return { college: created } as T;
  }

  // Auth: Register
  if (pathname === '/api/auth/register' && method === 'POST') {
    const body = parseBody(options);
    const fullName = String(body['fullName'] ?? '').trim();
    const email = String(body['email'] ?? '').trim().toLowerCase();
    const password = String(body['password'] ?? '');
    const collegeName = String(body['collegeName'] ?? '').trim();
    const department = String(body['department'] ?? '').trim();
    const graduationYear = Number(body['graduationYear']);
    const role: UserRole = body['role'] === 'alumni' ? 'alumni' : 'student';

    if (fullName.length < 2) throw new LocalApiError('Full name is required', 400);
    if (!email.includes('@')) throw new LocalApiError('Please enter a valid email address', 400);
    if (password.length < 8) throw new LocalApiError('Password must be at least 8 characters', 400);
    if (collegeName.length < 2) throw new LocalApiError('College name is required', 400);
    if (department.length < 2) throw new LocalApiError('Department is required', 400);
    if (!Number.isInteger(graduationYear) || graduationYear < 1960 || graduationYear > 2035) {
      throw new LocalApiError('Enter a valid graduation year', 400);
    }

    if (db.users.some((u) => u.email.toLowerCase() === email)) {
      throw new LocalApiError('An account with this email already exists.', 409);
    }

    const { college, verified } = resolveOrCreateCollege(db, collegeName, email);
    const passwordHash = await hashPasswordLocal(password);
    const user: StoredUser = {
      id: allocId(db),
      uid: null,
      email,
      passwordHash,
      fullName,
      role,
      collegeId: college.id,
      department,
      graduationYear,
      avatarUrl: null,
      collegeEmailVerified: verified,
    };
    db.users.push(user);

    if (role === 'alumni') {
      db.alumniProfiles.push({
        id: allocId(db),
        userId: user.id,
        collegeId: college.id,
        department,
        graduationBatch: graduationYear,
        currentCompany: 'Add your company',
        currentJobRole: 'Alumni Mentor',
        yearsExperience: Math.max(0, new Date().getFullYear() - graduationYear),
        salaryPackage: null,
        shareSalary: false,
        bio: '',
        linkedinUrl: null,
        avatarUrl: null,
        isFeatured: false,
        successStory: null,
        skills: [],
        milestones: [],
      });
    } else {
      db.studentProfiles.push({
        id: allocId(db),
        userId: user.id,
        collegeId: college.id,
        department,
        graduationYear,
        bio: '',
        careerInterests: '',
        linkedinUrl: null,
        avatarUrl: null,
      });
    }

    writeDb(db);
    setSessionUserId(user.id);
    return { token: `local-${user.id}`, user: toAuthUser(db, user) } as T;
  }

  // Auth: Login
  if (pathname === '/api/auth/login' && method === 'POST') {
    const body = parseBody(options);
    const email = String(body['email'] ?? '').trim().toLowerCase();
    const password = String(body['password'] ?? '');
    const user = db.users.find((u) => u.email.toLowerCase() === email);
    if (!user || !(await verifyPasswordLocal(password, user.passwordHash))) {
      throw new LocalApiError('Incorrect email or password.', 401);
    }
    setSessionUserId(user.id);
    return { token: `local-${user.id}`, user: toAuthUser(db, user) } as T;
  }

  // Auth: Google session
  if (pathname === '/api/auth/google-session' && method === 'POST') {
    const claims = overrideToken ? decodeJwtClaims(overrideToken) : null;
    if (!claims?.sub || !claims?.email) {
      throw new LocalApiError('Google sign-in token was invalid.', 401);
    }
    const existing =
      db.users.find((u) => u.uid === claims.sub) ||
      db.users.find((u) => u.email.toLowerCase() === claims.email!.toLowerCase());
    if (existing) {
      if (!existing.uid) existing.uid = claims.sub;
      writeDb(db);
      setSessionUserId(existing.id);
      return { needsOnboarding: false, token: `local-${existing.id}`, user: toAuthUser(db, existing) } as T;
    }
    return {
      needsOnboarding: true,
      profile: { email: claims.email, fullName: claims.name || '' },
    } as T;
  }

  // Auth: Google onboard
  if (pathname === '/api/auth/google-onboard' && method === 'POST') {
    const claims = overrideToken ? decodeJwtClaims(overrideToken) : null;
    if (!claims?.sub || !claims?.email) {
      throw new LocalApiError('Google sign-in session expired. Please try again.', 401);
    }
    const body = parseBody(options);
    const fullName = String(body['fullName'] || claims.name || 'Campus Member').trim();
    const collegeName = String(body['collegeName'] ?? '').trim();
    const department = String(body['department'] ?? '').trim();
    const graduationYear = Number(body['graduationYear']);
    const role: UserRole = body['role'] === 'alumni' ? 'alumni' : 'student';
    const { college, verified } = resolveOrCreateCollege(db, collegeName, claims.email);

    const user: StoredUser = {
      id: allocId(db),
      uid: claims.sub,
      email: claims.email.toLowerCase(),
      passwordHash: null,
      fullName,
      role,
      collegeId: college.id,
      department,
      graduationYear,
      avatarUrl: null,
      collegeEmailVerified: verified,
    };
    db.users.push(user);
    if (role === 'alumni') {
      db.alumniProfiles.push({
        id: allocId(db),
        userId: user.id,
        collegeId: college.id,
        department,
        graduationBatch: graduationYear,
        currentCompany: 'Add your company',
        currentJobRole: 'Alumni Mentor',
        yearsExperience: Math.max(0, new Date().getFullYear() - graduationYear),
        salaryPackage: null,
        shareSalary: false,
        bio: '',
        linkedinUrl: null,
        avatarUrl: null,
        isFeatured: false,
        successStory: null,
        skills: [],
        milestones: [],
      });
    } else {
      db.studentProfiles.push({
        id: allocId(db),
        userId: user.id,
        collegeId: college.id,
        department,
        graduationYear,
        bio: '',
        careerInterests: '',
        linkedinUrl: null,
        avatarUrl: null,
      });
    }
    writeDb(db);
    setSessionUserId(user.id);
    return { token: `local-${user.id}`, user: toAuthUser(db, user) } as T;
  }

  // Auth: Logout
  if (pathname === '/api/auth/logout' && method === 'POST') {
    setSessionUserId(null);
    return { ok: true } as T;
  }

  // Auth: Me
  if (pathname === '/api/auth/me' && method === 'GET') {
    const uid = getSessionUserId();
    const user = uid !== null ? db.users.find((u) => u.id === uid) : undefined;
    if (!user) return { user: null, unreadNotifications: 0, unreadMessages: 0 } as T;
    const unreadNotifications = db.notifications.filter((n) => n.userId === user.id && !n.isRead).length;
    const myConvIds = new Set(
      db.conversations
        .filter((c) => c.studentUserId === user.id || c.alumniUserId === user.id)
        .map((c) => c.id),
    );
    const unreadMessages = db.messages.filter(
      (m) => myConvIds.has(m.conversationId) && m.senderUserId !== user.id && !m.isRead,
    ).length;
    return { user: toAuthUser(db, user), unreadNotifications, unreadMessages } as T;
  }

  // Profile: Me
  if (pathname === '/api/profile/me' && method === 'GET') {
    const user = requireUser(db);
    const alumniProfile =
      user.role === 'alumni' ? db.alumniProfiles.find((p) => p.userId === user.id) ?? null : null;
    const studentProfile =
      user.role === 'student' ? db.studentProfiles.find((p) => p.userId === user.id) ?? null : null;
    return { user: toAuthUser(db, user), alumniProfile, studentProfile } as T;
  }

  // Profile: Update alumni
  if (pathname === '/api/profile/alumni' && method === 'PUT') {
    const user = requireUser(db);
    if (user.role !== 'alumni') throw new LocalApiError('This action is restricted to alumni accounts.', 403);
    const body = parseBody(options);
    const linkedinUrl = body['linkedinUrl'] ? String(body['linkedinUrl']).trim() : null;
    const avatarUrl = body['avatarUrl'] ? String(body['avatarUrl']).trim() : null;
    if (!isValidUrl(linkedinUrl) || !isValidUrl(avatarUrl)) {
      throw new LocalApiError('Profile links must start with http:// or https://', 400);
    }

    user.fullName = String(body['fullName'] ?? user.fullName).trim();
    user.department = String(body['department'] ?? user.department).trim();
    user.graduationYear = Number(body['graduationBatch'] ?? user.graduationYear);
    user.avatarUrl = avatarUrl;

    let profile = db.alumniProfiles.find((p) => p.userId === user.id);
    if (!profile) {
      profile = {
        id: allocId(db),
        userId: user.id,
        collegeId: user.collegeId,
        department: user.department,
        graduationBatch: user.graduationYear,
        currentCompany: '',
        currentJobRole: '',
        yearsExperience: 0,
        salaryPackage: null,
        shareSalary: false,
        bio: '',
        linkedinUrl: null,
        avatarUrl: null,
        isFeatured: false,
        successStory: null,
        skills: [],
        milestones: [],
      };
      db.alumniProfiles.push(profile);
    }
    profile.department = user.department;
    profile.graduationBatch = user.graduationYear;
    profile.currentCompany = String(body['currentCompany'] ?? '').trim();
    profile.currentJobRole = String(body['currentJobRole'] ?? '').trim();
    profile.yearsExperience = Number(body['yearsExperience'] ?? 0);
    profile.salaryPackage = body['salaryPackage'] ? String(body['salaryPackage']).trim() : null;
    profile.shareSalary = Boolean(body['shareSalary']);
    profile.bio = String(body['bio'] ?? '').trim();
    profile.linkedinUrl = linkedinUrl;
    profile.avatarUrl = avatarUrl;
    profile.skills = Array.isArray(body['skills'])
      ? body['skills'].map((s) => String(s).trim()).filter(Boolean)
      : [];
    if (Array.isArray(body['milestones'])) {
      profile.milestones = body['milestones'].map((m) => {
        const ms = m as Record<string, unknown>;
        return {
          id: typeof ms['id'] === 'number' ? ms['id'] : allocId(db),
          year: String(ms['year'] ?? '').trim(),
          title: String(ms['title'] ?? '').trim(),
          organization: String(ms['organization'] ?? '').trim(),
          description: String(ms['description'] ?? '').trim(),
        };
      });
    }
    writeDb(db);
    return { ok: true } as T;
  }

  // Profile: Update student
  if (pathname === '/api/profile/student' && method === 'PUT') {
    const user = requireUser(db);
    if (user.role !== 'student') throw new LocalApiError('This action is restricted to student accounts.', 403);
    const body = parseBody(options);
    const linkedinUrl = body['linkedinUrl'] ? String(body['linkedinUrl']).trim() : null;
    const avatarUrl = body['avatarUrl'] ? String(body['avatarUrl']).trim() : null;
    if (!isValidUrl(linkedinUrl) || !isValidUrl(avatarUrl)) {
      throw new LocalApiError('Profile links must start with http:// or https://', 400);
    }

    user.fullName = String(body['fullName'] ?? user.fullName).trim();
    user.department = String(body['department'] ?? user.department).trim();
    user.graduationYear = Number(body['graduationYear'] ?? user.graduationYear);
    user.avatarUrl = avatarUrl;

    let profile = db.studentProfiles.find((p) => p.userId === user.id);
    if (!profile) {
      profile = {
        id: allocId(db),
        userId: user.id,
        collegeId: user.collegeId,
        department: user.department,
        graduationYear: user.graduationYear,
        bio: '',
        careerInterests: '',
        linkedinUrl: null,
        avatarUrl: null,
      };
      db.studentProfiles.push(profile);
    }
    profile.department = user.department;
    profile.graduationYear = user.graduationYear;
    profile.bio = String(body['bio'] ?? '').trim();
    profile.careerInterests = String(body['careerInterests'] ?? '').trim();
    profile.linkedinUrl = linkedinUrl;
    profile.avatarUrl = avatarUrl;
    writeDb(db);
    return { ok: true } as T;
  }

  // Explore Alumni (strictly same college)
  if (pathname === '/api/alumni' && method === 'GET') {
    const user = requireUser(db);
    const search = (url.searchParams.get('search') || '').trim().toLowerCase();
    const department = url.searchParams.get('department') || '';
    const batch = url.searchParams.get('batch') || '';
    const company = url.searchParams.get('company') || '';
    const jobRole = url.searchParams.get('role') || '';
    const skillFilter = (url.searchParams.get('skill') || '').toLowerCase();

    const sameCollege = db.alumniProfiles
      .filter((p) => p.collegeId === user.collegeId && p.userId !== user.id)
      .map((p) => buildAlumnusSummary(db, p))
      .sort((a, b) => a.fullName.localeCompare(b.fullName));

    const facets = {
      departments: Array.from(new Set(sameCollege.map((a) => a.department))).sort(),
      batches: Array.from(new Set(sameCollege.map((a) => String(a.graduationBatch)))).sort(
        (a, b) => Number(b) - Number(a),
      ),
      companies: Array.from(new Set(sameCollege.map((a) => a.currentCompany))).sort(),
      roles: Array.from(new Set(sameCollege.map((a) => a.currentJobRole))).sort(),
      skills: Array.from(new Set(sameCollege.flatMap((a) => a.skills))).sort(),
    };

    const filtered = sameCollege.filter((a) => {
      if (department && a.department !== department) return false;
      if (batch && String(a.graduationBatch) !== batch) return false;
      if (company && a.currentCompany !== company) return false;
      if (jobRole && a.currentJobRole !== jobRole) return false;
      if (skillFilter && !a.skills.some((s) => s.toLowerCase().includes(skillFilter))) return false;
      if (search) {
        const hay = [a.fullName, a.department, a.currentCompany, a.currentJobRole, String(a.graduationBatch), ...a.skills]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

    return {
      collegeName: db.colleges.find((c) => c.id === user.collegeId)?.name ?? '',
      alumni: filtered,
      facets,
    } as T;
  }

  // Alumnus detail
  const alumniDetailMatch = pathname.match(/^\/api\/alumni\/(\d+)$/);
  if (alumniDetailMatch && method === 'GET') {
    const user = requireUser(db);
    const targetId = Number(alumniDetailMatch[1]);
    const profile = db.alumniProfiles.find((p) => p.userId === targetId);
    if (!profile) throw new LocalApiError('Alumnus profile not found.', 404);
    if (profile.collegeId !== user.collegeId) {
      throw new LocalApiError('You can only view alumni profiles from your own registered college.', 403);
    }
    const today = futureDateIso(0);
    const pendingSlotIds = new Set(
      db.requests
        .filter((r) => r.studentUserId === user.id && r.alumniUserId === targetId && r.status === 'pending')
        .map((r) => r.slotId),
    );
    const slots = db.slots
      .filter((s) => s.alumniUserId === targetId && s.slotDate >= today)
      .sort((a, b) => a.slotDate.localeCompare(b.slotDate) || a.startTime.localeCompare(b.startTime))
      .map((s) => ({
        ...s,
        requestedByMe: pendingSlotIds.has(s.id),
      }));
    return { alumnus: buildAlumnusSummary(db, profile), slots } as T;
  }

  // Students list (alumni only)
  if (pathname === '/api/students' && method === 'GET') {
    const user = requireUser(db);
    if (user.role !== 'alumni') throw new LocalApiError('This action is restricted to alumni accounts.', 403);
    const collegeName = db.colleges.find((c) => c.id === user.collegeId)?.name ?? '';
    const students = db.users
      .filter((u) => u.role === 'student' && u.collegeId === user.collegeId)
      .map((u) => {
        const sp = db.studentProfiles.find((p) => p.userId === u.id);
        const conv = db.conversations.find((c) => c.studentUserId === u.id && c.alumniUserId === user.id);
        const appointmentCount = db.appointments.filter(
          (a) => a.studentUserId === u.id && a.alumniUserId === user.id,
        ).length;
        return {
          userId: u.id,
          fullName: u.fullName,
          collegeName,
          department: sp?.department ?? u.department,
          graduationYear: sp?.graduationYear ?? u.graduationYear,
          avatarUrl: sp?.avatarUrl ?? u.avatarUrl,
          collegeEmailVerified: u.collegeEmailVerified,
          bio: sp?.bio ?? '',
          careerInterests: sp?.careerInterests ?? '',
          linkedinUrl: sp?.linkedinUrl ?? null,
          conversationId: conv?.id ?? null,
          appointmentCount,
        };
      });
    return { students } as T;
  }

  // Student detail (alumni only)
  const studentDetailMatch = pathname.match(/^\/api\/students\/(\d+)$/);
  if (studentDetailMatch && method === 'GET') {
    const user = requireUser(db);
    if (user.role !== 'alumni') throw new LocalApiError('This action is restricted to alumni accounts.', 403);
    const targetId = Number(studentDetailMatch[1]);
    const target = db.users.find((u) => u.id === targetId && u.role === 'student');
    if (!target) throw new LocalApiError('Student profile not found.', 404);
    if (target.collegeId !== user.collegeId) {
      throw new LocalApiError('You can only view students from your own college.', 403);
    }
    const sp = db.studentProfiles.find((p) => p.userId === target.id);
    const collegeName = db.colleges.find((c) => c.id === target.collegeId)?.name ?? '';
    const appointments = db.appointments
      .filter((a) => a.studentUserId === target.id && a.alumniUserId === user.id)
      .map((a) => ({
        id: a.id,
        scheduledDate: a.scheduledDate,
        startTime: a.startTime,
        endTime: a.endTime,
        topic: a.topic,
        status: a.status,
      }));
    return {
      student: {
        userId: target.id,
        fullName: target.fullName,
        collegeName,
        department: sp?.department ?? target.department,
        graduationYear: sp?.graduationYear ?? target.graduationYear,
        avatarUrl: sp?.avatarUrl ?? target.avatarUrl,
        collegeEmailVerified: target.collegeEmailVerified,
        bio: sp?.bio ?? '',
        careerInterests: sp?.careerInterests ?? '',
        linkedinUrl: sp?.linkedinUrl ?? null,
      },
      appointments,
    } as T;
  }

  // Availability: mine
  if (pathname === '/api/availability/mine' && method === 'GET') {
    const user = requireUser(db);
    if (user.role !== 'alumni') throw new LocalApiError('This action is restricted to alumni accounts.', 403);
    const slots = db.slots
      .filter((s) => s.alumniUserId === user.id)
      .sort((a, b) => a.slotDate.localeCompare(b.slotDate) || a.startTime.localeCompare(b.startTime))
      .map((s) => {
        const appt = db.appointments.find((a) => a.slotId === s.id && a.status === 'confirmed');
        const student = appt ? db.users.find((u) => u.id === appt.studentUserId) : undefined;
        return {
          ...s,
          booking: appt
            ? {
                slotId: s.id,
                studentName: student?.fullName ?? 'Student',
                topic: appt.topic,
                status: appt.status,
              }
            : null,
        };
      });
    return { slots } as T;
  }

  // Availability: create
  if (pathname === '/api/availability' && method === 'POST') {
    const user = requireUser(db);
    if (user.role !== 'alumni') throw new LocalApiError('This action is restricted to alumni accounts.', 403);
    const body = parseBody(options);
    const slotDate = String(body['slotDate'] ?? '');
    const slotInputs = Array.isArray(body['slots']) ? body['slots'] : [];
    const created: StoredSlot[] = [];
    for (const raw of slotInputs) {
      const s = raw as Record<string, unknown>;
      const startTime = String(s['startTime'] ?? '');
      const endTime = String(s['endTime'] ?? '');
      if (endTime <= startTime) throw new LocalApiError('End time must be after start time.', 400);
      const dup = db.slots.some(
        (x) => x.alumniUserId === user.id && x.slotDate === slotDate && x.startTime === startTime,
      );
      if (dup) continue;
      const item: StoredSlot = {
        id: allocId(db),
        alumniUserId: user.id,
        slotDate,
        startTime,
        endTime,
        isBooked: false,
        isUnavailable: false,
      };
      db.slots.push(item);
      created.push(item);
    }
    writeDb(db);
    return { createdCount: created.length, slots: created } as T;
  }

  // Availability: update / delete
  const slotMatch = pathname.match(/^\/api\/availability\/(\d+)$/);
  if (slotMatch && method === 'PUT') {
    const user = requireUser(db);
    if (user.role !== 'alumni') throw new LocalApiError('This action is restricted to alumni accounts.', 403);
    const slotId = Number(slotMatch[1]);
    const slot = db.slots.find((s) => s.id === slotId && s.alumniUserId === user.id);
    if (!slot) throw new LocalApiError('Availability slot not found.', 404);
    if (slot.isBooked) {
      throw new LocalApiError('This slot is already booked. Cancel the appointment before editing it.', 409);
    }
    const body = parseBody(options);
    const nextDate = typeof body['slotDate'] === 'string' ? body['slotDate'] : slot.slotDate;
    const nextStart = typeof body['startTime'] === 'string' ? body['startTime'] : slot.startTime;
    const nextEnd = typeof body['endTime'] === 'string' ? body['endTime'] : slot.endTime;
    if (nextEnd <= nextStart) throw new LocalApiError('End time must be after start time.', 400);
    const conflict = db.slots.some(
      (x) =>
        x.id !== slot.id &&
        x.alumniUserId === user.id &&
        x.slotDate === nextDate &&
        x.startTime === nextStart,
    );
    if (conflict) throw new LocalApiError('You already have a slot at that date and time.', 409);
    slot.slotDate = nextDate;
    slot.startTime = nextStart;
    slot.endTime = nextEnd;
    if (typeof body['isUnavailable'] === 'boolean') {
      slot.isUnavailable = body['isUnavailable'];
    }
    writeDb(db);
    return { slot } as T;
  }

  if (slotMatch && method === 'DELETE') {
    const user = requireUser(db);
    if (user.role !== 'alumni') throw new LocalApiError('This action is restricted to alumni accounts.', 403);
    const slotId = Number(slotMatch[1]);
    const idx = db.slots.findIndex((s) => s.id === slotId && s.alumniUserId === user.id);
    if (idx === -1) throw new LocalApiError('Availability slot not found.', 404);
    if (db.slots[idx].isBooked) {
      throw new LocalApiError('This slot is already booked. Cancel the appointment before removing it.', 409);
    }
    db.slots.splice(idx, 1);
    writeDb(db);
    return { ok: true } as T;
  }

  // Appointment request create
  if (pathname === '/api/appointments/requests' && method === 'POST') {
    const user = requireUser(db);
    if (user.role !== 'student') throw new LocalApiError('This action is restricted to student accounts.', 403);
    const body = parseBody(options);
    const slotId = Number(body['slotId']);
    const topic = String(body['topic'] ?? '').trim();
    const notes = String(body['notes'] ?? '').trim();
    if (topic.length < 3) throw new LocalApiError('Please share a brief mentorship topic', 400);

    const slot = db.slots.find((s) => s.id === slotId);
    if (!slot) throw new LocalApiError('Selected slot was not found.', 404);
    if (slot.isBooked) throw new LocalApiError('This slot has already been booked by another student.', 409);
    if (slot.isUnavailable) throw new LocalApiError('This slot has been marked unavailable by the alumnus.', 409);

    const alumniUser = db.users.find((u) => u.id === slot.alumniUserId && u.role === 'alumni');
    if (!alumniUser || alumniUser.collegeId !== user.collegeId) {
      throw new LocalApiError('You can only book alumni from your own college.', 403);
    }
    if (db.requests.some((r) => r.slotId === slot.id && r.studentUserId === user.id && r.status === 'pending')) {
      throw new LocalApiError('You already have a pending request for this slot.', 409);
    }
    const reqItem: StoredRequest = {
      id: allocId(db),
      slotId: slot.id,
      studentUserId: user.id,
      alumniUserId: alumniUser.id,
      topic,
      notes,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    db.requests.unshift(reqItem);
    addNotification(
      db,
      alumniUser.id,
      'New appointment request',
      `${user.fullName} requested ${slot.slotDate} at ${slot.startTime} for "${topic}".`,
      'appointment',
      reqItem.id,
    );
    writeDb(db);
    localEvents.emit('appointment:updated', { requestId: reqItem.id });
    localEvents.emit('notification:new');
    return { request: reqItem } as T;
  }

  // Appointments list
  if (pathname === '/api/appointments' && method === 'GET') {
    const user = requireUser(db);
    const isAlumni = user.role === 'alumni';
    const tzOffset = Number(url.searchParams.get('tzOffset')) || 0;

    const requests: AppointmentRequestItem[] = db.requests
      .filter((r) => (isAlumni ? r.alumniUserId === user.id : r.studentUserId === user.id))
      .map((r) => {
        const slot = db.slots.find((s) => s.id === r.slotId);
        const cp = db.users.find((u) => u.id === (isAlumni ? r.studentUserId : r.alumniUserId));
        return {
          ...r,
          slotDate: slot?.slotDate ?? '',
          startTime: slot?.startTime ?? '',
          endTime: slot?.endTime ?? '',
          counterpartName: cp?.fullName ?? 'Member',
          counterpartDepartment: cp?.department ?? '',
          counterpartAvatar: cp?.avatarUrl ?? null,
        };
      });

    const confirmed: ConfirmedAppointmentItem[] = db.appointments
      .filter((a) => (isAlumni ? a.alumniUserId === user.id : a.studentUserId === user.id))
      .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate) || a.startTime.localeCompare(b.startTime))
      .map((a) => {
        const cp = db.users.find((u) => u.id === (isAlumni ? a.studentUserId : a.alumniUserId));
        const win = computeMeetingWindow(a.scheduledDate, a.startTime, a.endTime, tzOffset);
        return {
          ...a,
          counterpartName: cp?.fullName ?? 'Member',
          counterpartDepartment: cp?.department ?? '',
          counterpartAvatar: cp?.avatarUrl ?? null,
          callWindowState: a.status === 'confirmed' ? win.state : 'ended',
          canJoinVideo: a.status === 'confirmed' && win.canJoin,
        };
      });

    return { requests, confirmed } as T;
  }

  // Accept request
  const acceptMatch = pathname.match(/^\/api\/appointments\/requests\/(\d+)\/accept$/);
  if (acceptMatch && method === 'POST') {
    const user = requireUser(db);
    if (user.role !== 'alumni') throw new LocalApiError('This action is restricted to alumni accounts.', 403);
    const reqId = Number(acceptMatch[1]);
    const reqItem = db.requests.find((r) => r.id === reqId && r.alumniUserId === user.id);
    if (!reqItem) throw new LocalApiError('Appointment request not found.', 404);
    if (reqItem.status !== 'pending') throw new LocalApiError('This request has already been processed.', 409);

    const slot = db.slots.find((s) => s.id === reqItem.slotId);
    if (!slot || slot.isBooked || slot.isUnavailable) {
      throw new LocalApiError('This slot is already booked or marked unavailable.', 409);
    }

    slot.isBooked = true;
    reqItem.status = 'confirmed';
    for (const other of db.requests) {
      if (other.id !== reqItem.id && other.slotId === slot.id && other.status === 'pending') {
        other.status = 'rejected';
        addNotification(
          db,
          other.studentUserId,
          'Slot no longer available',
          `The slot on ${slot.slotDate} at ${slot.startTime} was confirmed for another student.`,
          'appointment',
          other.id,
        );
      }
    }

    const appt: StoredAppointment = {
      id: allocId(db),
      requestId: reqItem.id,
      slotId: slot.id,
      studentUserId: reqItem.studentUserId,
      alumniUserId: user.id,
      meetingRoomId: randomRoomId(),
      scheduledDate: slot.slotDate,
      startTime: slot.startTime,
      endTime: slot.endTime,
      topic: reqItem.topic,
      status: 'confirmed',
    };
    db.appointments.push(appt);

    if (!db.conversations.some((c) => c.studentUserId === reqItem.studentUserId && c.alumniUserId === user.id)) {
      db.conversations.push({
        id: allocId(db),
        studentUserId: reqItem.studentUserId,
        alumniUserId: user.id,
        createdAt: new Date().toISOString(),
        lastMessageAt: new Date().toISOString(),
      });
    }

    addNotification(
      db,
      reqItem.studentUserId,
      'Appointment confirmed',
      `${user.fullName} accepted your session on ${slot.slotDate} at ${slot.startTime}.`,
      'appointment',
      appt.id,
    );
    addNotification(
      db,
      user.id,
      'Session scheduled',
      `Slot ${slot.slotDate} at ${slot.startTime} is now booked and blocked.`,
      'appointment',
      appt.id,
    );
    writeDb(db);
    localEvents.emit('appointment:updated', { id: appt.id });
    localEvents.emit('notification:new');
    return { appointment: appt } as T;
  }

  // Reject request
  const rejectMatch = pathname.match(/^\/api\/appointments\/requests\/(\d+)\/reject$/);
  if (rejectMatch && method === 'POST') {
    const user = requireUser(db);
    if (user.role !== 'alumni') throw new LocalApiError('This action is restricted to alumni accounts.', 403);
    const reqId = Number(rejectMatch[1]);
    const reqItem = db.requests.find((r) => r.id === reqId && r.alumniUserId === user.id);
    if (!reqItem) throw new LocalApiError('Appointment request not found.', 404);
    reqItem.status = 'rejected';
    addNotification(db, reqItem.studentUserId, 'Appointment declined', `${user.fullName} declined your request for "${reqItem.topic}".`, 'appointment', reqItem.id);
    writeDb(db);
    localEvents.emit('appointment:updated');
    localEvents.emit('notification:new');
    return { ok: true } as T;
  }

  // Cancel appointment
  const cancelMatch = pathname.match(/^\/api\/appointments\/(\d+)\/cancel$/);
  if (cancelMatch && method === 'POST') {
    const user = requireUser(db);
    const apptId = Number(cancelMatch[1]);
    const appt = db.appointments.find(
      (a) => a.id === apptId && (a.studentUserId === user.id || a.alumniUserId === user.id),
    );
    if (!appt) throw new LocalApiError('Appointment not found.', 404);
    appt.status = 'cancelled';
    const reqItem = db.requests.find((r) => r.id === appt.requestId);
    if (reqItem) reqItem.status = 'cancelled';
    const slot = db.slots.find((s) => s.id === appt.slotId);
    if (slot) slot.isBooked = false;
    const otherId = appt.studentUserId === user.id ? appt.alumniUserId : appt.studentUserId;
    addNotification(db, otherId, 'Appointment cancelled', `${user.fullName} cancelled "${appt.topic}".`, 'appointment', appt.id);
    writeDb(db);
    localEvents.emit('appointment:updated');
    localEvents.emit('notification:new');
    return { ok: true } as T;
  }

  // Complete appointment
  const completeMatch = pathname.match(/^\/api\/appointments\/(\d+)\/complete$/);
  if (completeMatch && method === 'POST') {
    const user = requireUser(db);
    const apptId = Number(completeMatch[1]);
    const appt = db.appointments.find(
      (a) => a.id === apptId && (a.studentUserId === user.id || a.alumniUserId === user.id),
    );
    if (!appt) throw new LocalApiError('Appointment not found.', 404);
    appt.status = 'completed';
    const reqItem = db.requests.find((r) => r.id === appt.requestId);
    if (reqItem) reqItem.status = 'completed';
    const otherId = appt.studentUserId === user.id ? appt.alumniUserId : appt.studentUserId;
    addNotification(db, otherId, 'Appointment completed', `"${appt.topic}" was marked completed.`, 'appointment', appt.id);
    writeDb(db);
    localEvents.emit('appointment:updated');
    localEvents.emit('notification:new');
    return { ok: true } as T;
  }

  // Reschedule appointment
  const rescheduleMatch = pathname.match(/^\/api\/appointments\/(\d+)\/reschedule$/);
  if (rescheduleMatch && method === 'POST') {
    const user = requireUser(db);
    if (user.role !== 'student') throw new LocalApiError('This action is restricted to student accounts.', 403);
    const apptId = Number(rescheduleMatch[1]);
    const body = parseBody(options);
    const newSlotId = Number(body['newSlotId']);
    const appt = db.appointments.find((a) => a.id === apptId && a.studentUserId === user.id);
    if (!appt) throw new LocalApiError('Appointment not found.', 404);
    const newSlot = db.slots.find(
      (s) => s.id === newSlotId && s.alumniUserId === appt.alumniUserId && !s.isBooked && !s.isUnavailable,
    );
    if (!newSlot) throw new LocalApiError('The requested new slot is unavailable.', 409);

    appt.status = 'cancelled';
    const oldReq = db.requests.find((r) => r.id === appt.requestId);
    if (oldReq) oldReq.status = 'cancelled';
    const oldSlot = db.slots.find((s) => s.id === appt.slotId);
    if (oldSlot) oldSlot.isBooked = false;

    const newReq: StoredRequest = {
      id: allocId(db),
      slotId: newSlot.id,
      studentUserId: user.id,
      alumniUserId: appt.alumniUserId,
      topic: appt.topic,
      notes: String(body['notes'] || `Rescheduled from ${appt.scheduledDate} ${appt.startTime}`),
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    db.requests.unshift(newReq);
    addNotification(
      db,
      appt.alumniUserId,
      'Reschedule requested',
      `${user.fullName} requested to move "${appt.topic}" to ${newSlot.slotDate} at ${newSlot.startTime}.`,
      'appointment',
      newReq.id,
    );
    writeDb(db);
    localEvents.emit('appointment:updated');
    localEvents.emit('notification:new');
    return { request: newReq } as T;
  }

  // Meeting room
  const meetingMatch = pathname.match(/^\/api\/appointments\/(\d+)\/meeting$/);
  if (meetingMatch && method === 'GET') {
    const user = requireUser(db);
    const apptId = Number(meetingMatch[1]);
    const appt = db.appointments.find((a) => a.id === apptId);
    if (!appt) throw new LocalApiError('Appointment not found.', 404);
    if (appt.studentUserId !== user.id && appt.alumniUserId !== user.id) {
      throw new LocalApiError('Only the two scheduled participants may access this video call.', 403);
    }
    if (appt.status !== 'confirmed') throw new LocalApiError('This meeting is no longer active.', 409);
    const tzOffset = Number(url.searchParams.get('tzOffset')) || 0;
    const win = computeMeetingWindow(appt.scheduledDate, appt.startTime, appt.endTime, tzOffset);
    const cpId = appt.studentUserId === user.id ? appt.alumniUserId : appt.studentUserId;
    const cp = db.users.find((u) => u.id === cpId);
    return {
      meetingRoomId: appt.meetingRoomId,
      joinUrl: `https://meet.jit.si/${encodeURIComponent(appt.meetingRoomId)}`,
      scheduledDate: appt.scheduledDate,
      startTime: appt.startTime,
      endTime: appt.endTime,
      topic: appt.topic,
      counterpartName: cp?.fullName ?? 'Participant',
      windowState: win.state,
      canJoin: win.canJoin,
    } as T;
  }

  // Conversations list
  if (pathname === '/api/conversations' && method === 'GET') {
    const user = requireUser(db);
    const isAlumni = user.role === 'alumni';
    const list = db.conversations
      .filter((c) => (isAlumni ? c.alumniUserId === user.id : c.studentUserId === user.id))
      .sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt))
      .map((c) => {
        const cpId = isAlumni ? c.studentUserId : c.alumniUserId;
        const cp = db.users.find((u) => u.id === cpId);
        const convMsgs = db.messages.filter((m) => m.conversationId === c.id);
        const last = convMsgs[convMsgs.length - 1] ?? null;
        const unreadCount = convMsgs.filter((m) => m.senderUserId !== user.id && !m.isRead).length;
        return {
          id: c.id,
          studentUserId: c.studentUserId,
          alumniUserId: c.alumniUserId,
          lastMessageAt: c.lastMessageAt,
          counterpartId: cpId,
          counterpartName: cp?.fullName ?? 'Member',
          counterpartDepartment: cp?.department ?? '',
          counterpartRole: cp?.role ?? (isAlumni ? 'student' : 'alumni'),
          counterpartAvatar: cp?.avatarUrl ?? null,
          lastMessage: last
            ? { body: last.body, senderUserId: last.senderUserId, createdAt: last.createdAt }
            : null,
          unreadCount,
        };
      });
    return { conversations: list } as T;
  }

  // Create or fetch conversation
  if (pathname === '/api/conversations' && method === 'POST') {
    const user = requireUser(db);
    const body = parseBody(options);
    const targetUserId = Number(body['targetUserId']);
    const target = db.users.find((u) => u.id === targetUserId);
    if (!target || target.collegeId !== user.collegeId || target.role === user.role) {
      throw new LocalApiError('You can only message connected members from your own college.', 403);
    }
    const studentUserId = user.role === 'student' ? user.id : target.id;
    const alumniUserId = user.role === 'alumni' ? user.id : target.id;
    let conv = db.conversations.find(
      (c) => c.studentUserId === studentUserId && c.alumniUserId === alumniUserId,
    );
    if (!conv) {
      const now = new Date().toISOString();
      conv = { id: allocId(db), studentUserId, alumniUserId, createdAt: now, lastMessageAt: now };
      db.conversations.push(conv);
      writeDb(db);
    }
    return { conversation: conv } as T;
  }

  // Messages list & send
  const msgMatch = pathname.match(/^\/api\/conversations\/(\d+)\/messages$/);
  if (msgMatch && method === 'GET') {
    const user = requireUser(db);
    const convId = Number(msgMatch[1]);
    const conv = db.conversations.find((c) => c.id === convId);
    if (!conv) throw new LocalApiError('Conversation not found.', 404);
    if (conv.studentUserId !== user.id && conv.alumniUserId !== user.id) {
      throw new LocalApiError('Access to this private conversation is restricted.', 403);
    }
    let changed = false;
    const rows = db.messages.filter((m) => m.conversationId === convId);
    for (const m of rows) {
      if (m.senderUserId !== user.id && !m.isRead) {
        m.isRead = true;
        changed = true;
      }
    }
    if (changed) writeDb(db);
    return { messages: rows } as T;
  }

  if (msgMatch && method === 'POST') {
    const user = requireUser(db);
    const convId = Number(msgMatch[1]);
    const conv = db.conversations.find((c) => c.id === convId);
    if (!conv) throw new LocalApiError('Conversation not found.', 404);
    if (conv.studentUserId !== user.id && conv.alumniUserId !== user.id) {
      throw new LocalApiError('Access to this private conversation is restricted.', 403);
    }
    const body = parseBody(options);
    const text = String(body['body'] ?? '').trim();
    if (!text) throw new LocalApiError('Message cannot be empty', 400);
    const msg: ChatMessage = {
      id: allocId(db),
      conversationId: convId,
      senderUserId: user.id,
      body: text,
      isRead: false,
      createdAt: new Date().toISOString(),
    };
    db.messages.push(msg);
    conv.lastMessageAt = msg.createdAt;
    const recipientId = conv.studentUserId === user.id ? conv.alumniUserId : conv.studentUserId;
    addNotification(
      db,
      recipientId,
      `New message from ${user.fullName}`,
      text.length > 90 ? `${text.slice(0, 90)}…` : text,
      'message',
      convId,
    );
    writeDb(db);
    localEvents.emit('message:new', msg);
    localEvents.emit('notification:new');
    return { message: msg } as T;
  }

  // Notifications
  if (pathname === '/api/notifications' && method === 'GET') {
    const user = requireUser(db);
    const rows = db.notifications.filter((n) => n.userId === user.id).slice(0, 30);
    return { notifications: rows } as T;
  }

  if (pathname === '/api/notifications/read-all' && method === 'POST') {
    const user = requireUser(db);
    for (const n of db.notifications) {
      if (n.userId === user.id) n.isRead = true;
    }
    writeDb(db);
    return { ok: true } as T;
  }

  throw new LocalApiError('API endpoint not found.', 404);
}
