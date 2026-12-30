export type UserRole = 'student' | 'alumni';

export interface AuthUser {
  id: number;
  uid: string | null;
  email: string;
  fullName: string;
  role: UserRole;
  collegeId: number;
  collegeName: string;
  department: string;
  graduationYear: number;
  avatarUrl: string | null;
  collegeEmailVerified: boolean;
}

export interface CareerMilestone {
  id?: number;
  year: string;
  title: string;
  organization: string;
  description: string;
}

export interface CollegeOption {
  id: number;
  name: string;
  city: string | null;
  domain?: string | null;
}

export interface AlumnusSummary {
  userId: number;
  fullName: string;
  collegeName: string;
  department: string;
  graduationBatch: number;
  currentCompany: string;
  currentJobRole: string;
  yearsExperience: number;
  salaryPackage: string | null;
  bio: string;
  linkedinUrl?: string | null;
  avatarUrl: string | null;
  skills: string[];
  successStory?: string | null;
  milestones?: CareerMilestone[];
  openSlotsCount?: number;
}

export interface StudentSummary {
  userId: number;
  fullName: string;
  collegeName: string;
  department: string;
  graduationYear: number;
  avatarUrl: string | null;
  collegeEmailVerified: boolean;
  bio: string;
  careerInterests: string;
  linkedinUrl: string | null;
  conversationId?: number | null;
  appointmentCount?: number;
}

export interface AvailabilitySlot {
  id: number;
  slotDate: string;
  startTime: string;
  endTime: string;
  isBooked: boolean;
  isUnavailable?: boolean;
  requestedByMe?: boolean;
  booking?: {
    slotId: number;
    studentName: string;
    topic: string;
    status: string;
  } | null;
}

export type AppointmentStatus =
  | 'pending'
  | 'confirmed'
  | 'rejected'
  | 'cancelled'
  | 'completed';

export interface AppointmentRequestItem {
  id: number;
  slotId: number;
  studentUserId: number;
  alumniUserId: number;
  topic: string;
  notes: string;
  status: AppointmentStatus;
  createdAt: string;
  slotDate: string;
  startTime: string;
  endTime: string;
  counterpartName: string;
  counterpartDepartment: string;
  counterpartAvatar: string | null;
}

export interface ConfirmedAppointmentItem {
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
  counterpartName: string;
  counterpartDepartment: string;
  counterpartAvatar: string | null;
  callWindowState: 'active' | 'upcoming' | 'ended';
  canJoinVideo: boolean;
}

export interface ConversationItem {
  id: number;
  studentUserId: number;
  alumniUserId: number;
  lastMessageAt: string;
  counterpartId: number;
  counterpartName: string;
  counterpartDepartment: string;
  counterpartRole: UserRole;
  counterpartAvatar: string | null;
  lastMessage: {
    body: string;
    senderUserId: number;
    createdAt: string;
  } | null;
  unreadCount: number;
}

export interface ChatMessage {
  id: number;
  conversationId: number;
  senderUserId: number;
  body: string;
  isRead: boolean;
  createdAt: string;
}

export interface NotificationItem {
  id: number;
  userId: number;
  title: string;
  body: string;
  type: 'appointment' | 'message' | 'system';
  relatedId: number | null;
  isRead: boolean;
  createdAt: string;
}

export type AppPage =
  | 'home'
  | 'auth'
  | 'explore'
  | 'connections'
  | 'appointments'
  | 'profile';
