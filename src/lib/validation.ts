import { z } from 'zod';

export const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required').max(120),
  email: z.string().trim().email('Please enter a valid email address').max(160),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  collegeName: z.string().trim().min(2, 'College name is required').max(160),
  department: z.string().trim().min(2, 'Department is required').max(100),
  graduationYear: z.coerce
    .number()
    .int()
    .min(1960, 'Enter a valid graduation year')
    .max(2035, 'Enter a valid graduation year'),
  role: z.enum(['student', 'alumni']),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

export const googleOnboardingSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  collegeName: z.string().trim().min(2, 'College name is required').max(160),
  department: z.string().trim().min(2, 'Department is required').max(100),
  graduationYear: z.coerce.number().int().min(1960).max(2035),
  role: z.enum(['student', 'alumni']),
});

export const milestoneSchema = z.object({
  year: z.string().trim().min(2).max(20),
  title: z.string().trim().min(2).max(120),
  organization: z.string().trim().min(1).max(120),
  description: z.string().trim().max(400).optional().default(''),
});

export const alumniProfileUpdateSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  department: z.string().trim().min(2).max(100),
  graduationBatch: z.coerce.number().int().min(1960).max(2035),
  currentCompany: z.string().trim().min(1).max(120),
  currentJobRole: z.string().trim().min(1).max(120),
  yearsExperience: z.coerce.number().int().min(0).max(60),
  salaryPackage: z.string().trim().max(60).optional().nullable(),
  shareSalary: z.boolean().default(false),
  bio: z.string().trim().max(2000).default(''),
  linkedinUrl: z.string().trim().max(300).optional().nullable(),
  avatarUrl: z.string().trim().max(500).optional().nullable(),
  skills: z.array(z.string().trim().min(1).max(50)).max(25).default([]),
  milestones: z.array(milestoneSchema).max(15).optional(),
});

export const studentProfileUpdateSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  department: z.string().trim().min(2).max(100),
  graduationYear: z.coerce.number().int().min(1960).max(2035),
  bio: z.string().trim().max(1500).default(''),
  careerInterests: z.string().trim().max(500).default(''),
  linkedinUrl: z.string().trim().max(300).optional().nullable(),
  avatarUrl: z.string().trim().max(500).optional().nullable(),
});

export const registerCollegeSchema = z.object({
  name: z.string().trim().min(3, 'Enter the official college name').max(160),
  city: z.string().trim().max(100).optional().nullable(),
  domain: z
    .string()
    .trim()
    .max(120)
    .optional()
    .nullable()
    .refine(
      (val) => !val || /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(val.replace(/^@/, '')),
      'Enter a valid domain such as ksrce.ac.in',
    ),
});

export const updateSlotSchema = z.object({
  slotDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format').optional(),
  startTime: z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:MM time format').optional(),
  endTime: z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:MM time format').optional(),
  isUnavailable: z.boolean().optional(),
});

export const createSlotsSchema = z.object({
  slotDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format'),
  slots: z
    .array(
      z.object({
        startTime: z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:MM time format'),
        endTime: z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:MM time format'),
      }),
    )
    .min(1, 'Add at least one time slot')
    .max(20),
});

export const createAppointmentRequestSchema = z.object({
  slotId: z.coerce.number().int().positive(),
  topic: z.string().trim().min(3, 'Please share a brief mentorship topic').max(160),
  notes: z.string().trim().max(1000).optional().default(''),
});

export const rescheduleRequestSchema = z.object({
  newSlotId: z.coerce.number().int().positive(),
  notes: z.string().trim().max(600).optional().default(''),
});

export const sendMessageSchema = z.object({
  body: z.string().trim().min(1, 'Message cannot be empty').max(3000),
});

export const contactSchema = z.object({
  name: z.string().trim().min(2, 'Please enter your name').max(120),
  email: z.string().trim().email('Please enter a valid email address').max(160),
  subject: z.string().trim().min(2, 'Please enter a subject').max(160),
  message: z.string().trim().min(10, 'Message must be at least 10 characters').max(2000),
});
