import {
  boolean,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const colleges = pgTable('colleges', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  domain: text('domain'),
  city: text('city'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').unique(), // Firebase Auth UID for Google Sign-In
    email: text('email').notNull().unique(),
    passwordHash: text('password_hash'), // scrypt hash (salt:hash) for email/password accounts
    fullName: text('full_name').notNull(),
    role: text('role').notNull(), // 'student' | 'alumni'
    collegeId: integer('college_id')
      .references(() => colleges.id)
      .notNull(),
    department: text('department').notNull(),
    graduationYear: integer('graduation_year').notNull(),
    avatarUrl: text('avatar_url'),
    collegeEmailVerified: boolean('college_email_verified').default(false).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('users_college_role_idx').on(table.collegeId, table.role),
  ],
);

export const alumniProfiles = pgTable(
  'alumni_profiles',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull()
      .unique(),
    collegeId: integer('college_id')
      .references(() => colleges.id)
      .notNull(),
    department: text('department').notNull(),
    graduationBatch: integer('graduation_batch').notNull(),
    currentCompany: text('current_company').notNull(),
    currentJobRole: text('current_job_role').notNull(),
    yearsExperience: integer('years_experience').default(0).notNull(),
    salaryPackage: text('salary_package'),
    shareSalary: boolean('share_salary').default(false).notNull(),
    bio: text('bio').default('').notNull(),
    linkedinUrl: text('linkedin_url'),
    avatarUrl: text('avatar_url'),
    isFeatured: boolean('is_featured').default(false).notNull(),
    successStory: text('success_story'),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('alumni_college_idx').on(table.collegeId),
    index('alumni_company_idx').on(table.currentCompany),
    index('alumni_dept_idx').on(table.department),
  ],
);

export const studentProfiles = pgTable('student_profiles', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  collegeId: integer('college_id')
    .references(() => colleges.id)
    .notNull(),
  department: text('department').notNull(),
  graduationYear: integer('graduation_year').notNull(),
  bio: text('bio').default('').notNull(),
  careerInterests: text('career_interests').default('').notNull(),
  linkedinUrl: text('linkedin_url'),
  avatarUrl: text('avatar_url'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const skills = pgTable('skills', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
});

export const alumniSkills = pgTable(
  'alumni_skills',
  {
    id: serial('id').primaryKey(),
    alumniProfileId: integer('alumni_profile_id')
      .references(() => alumniProfiles.id, { onDelete: 'cascade' })
      .notNull(),
    skillId: integer('skill_id')
      .references(() => skills.id, { onDelete: 'cascade' })
      .notNull(),
  },
  (table) => [
    uniqueIndex('alumni_skill_unique_idx').on(table.alumniProfileId, table.skillId),
  ],
);

export const careerMilestones = pgTable(
  'career_milestones',
  {
    id: serial('id').primaryKey(),
    alumniProfileId: integer('alumni_profile_id')
      .references(() => alumniProfiles.id, { onDelete: 'cascade' })
      .notNull(),
    year: text('year').notNull(),
    title: text('title').notNull(),
    organization: text('organization').notNull(),
    description: text('description').default('').notNull(),
    sortOrder: integer('sort_order').default(0).notNull(),
  },
  (table) => [index('career_milestones_alumni_idx').on(table.alumniProfileId)],
);

export const availabilitySlots = pgTable(
  'availability_slots',
  {
    id: serial('id').primaryKey(),
    alumniUserId: integer('alumni_user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    slotDate: text('slot_date').notNull(), // YYYY-MM-DD
    startTime: text('start_time').notNull(), // HH:MM (24h)
    endTime: text('end_time').notNull(), // HH:MM (24h)
    isBooked: boolean('is_booked').default(false).notNull(),
    isUnavailable: boolean('is_unavailable').default(false).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('alumni_slot_unique_idx').on(
      table.alumniUserId,
      table.slotDate,
      table.startTime,
    ),
    index('availability_date_idx').on(table.alumniUserId, table.slotDate),
  ],
);

export const appointmentRequests = pgTable(
  'appointment_requests',
  {
    id: serial('id').primaryKey(),
    slotId: integer('slot_id')
      .references(() => availabilitySlots.id, { onDelete: 'cascade' })
      .notNull(),
    studentUserId: integer('student_user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    alumniUserId: integer('alumni_user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    topic: text('topic').notNull(),
    notes: text('notes').default('').notNull(),
    status: text('status').default('pending').notNull(), // pending | confirmed | rejected | cancelled | completed
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('appt_req_student_idx').on(table.studentUserId),
    index('appt_req_alumni_idx').on(table.alumniUserId),
    index('appt_req_slot_idx').on(table.slotId),
  ],
);

export const confirmedAppointments = pgTable(
  'confirmed_appointments',
  {
    id: serial('id').primaryKey(),
    requestId: integer('request_id')
      .references(() => appointmentRequests.id, { onDelete: 'cascade' })
      .notNull()
      .unique(),
    slotId: integer('slot_id')
      .references(() => availabilitySlots.id, { onDelete: 'cascade' })
      .notNull()
      .unique(),
    studentUserId: integer('student_user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    alumniUserId: integer('alumni_user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    meetingRoomId: text('meeting_room_id').notNull().unique(),
    scheduledDate: text('scheduled_date').notNull(), // YYYY-MM-DD
    startTime: text('start_time').notNull(), // HH:MM
    endTime: text('end_time').notNull(), // HH:MM
    topic: text('topic').notNull(),
    status: text('status').default('confirmed').notNull(), // confirmed | cancelled | completed
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('confirmed_student_idx').on(table.studentUserId),
    index('confirmed_alumni_idx').on(table.alumniUserId),
  ],
);

export const privateConversations = pgTable(
  'private_conversations',
  {
    id: serial('id').primaryKey(),
    studentUserId: integer('student_user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    alumniUserId: integer('alumni_user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    lastMessageAt: timestamp('last_message_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('conv_pair_unique_idx').on(table.studentUserId, table.alumniUserId),
  ],
);

export const messages = pgTable(
  'messages',
  {
    id: serial('id').primaryKey(),
    conversationId: integer('conversation_id')
      .references(() => privateConversations.id, { onDelete: 'cascade' })
      .notNull(),
    senderUserId: integer('sender_user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    body: text('body').notNull(),
    isRead: boolean('is_read').default(false).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('messages_conv_idx').on(table.conversationId, table.createdAt),
  ],
);

export const notifications = pgTable(
  'notifications',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    body: text('body').notNull(),
    type: text('type').notNull(), // appointment | message | system
    relatedId: integer('related_id'),
    isRead: boolean('is_read').default(false).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('notifications_user_idx').on(table.userId, table.createdAt)],
);

export const contactMessages = pgTable('contact_messages', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull(),
  subject: text('subject').notNull(),
  message: text('message').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});
