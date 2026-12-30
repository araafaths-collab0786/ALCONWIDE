import { useEffect, useState } from 'react';
import { Calendar, ExternalLink, MessageSquare, X } from 'lucide-react';
import { apiRequest } from '../lib/api.ts';
import type { StudentSummary } from '../types.ts';
import { Avatar } from './Avatar.tsx';

interface SharedAppointment {
  id: number;
  scheduledDate: string;
  startTime: string;
  endTime: string;
  topic: string;
  status: string;
}

interface StudentDetailModalProps {
  studentUserId: number;
  onClose: () => void;
  onStartChat: (targetUserId: number) => void;
}

export function StudentDetailModal({
  studentUserId,
  onClose,
  onStartChat,
}: StudentDetailModalProps) {
  const [student, setStudent] = useState<StudentSummary | null>(null);
  const [appointments, setAppointments] = useState<SharedAppointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    apiRequest<{ student: StudentSummary; appointments: SharedAppointment[] }>(
      `/api/students/${studentUserId}`,
    )
      .then((res) => {
        if (!cancelled) {
          setStudent(res.student);
          setAppointments(res.appointments);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load student details.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [studentUserId]);

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0A2B29]/80 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Student profile details"
    >
      <div className="bg-[#FAF0E4] border border-[#D5B290] rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col">
        <div className="bg-[#0F3D3A] text-[#F5DABF] px-6 py-4 flex items-center justify-between gap-4">
          <p className="font-serif text-lg font-semibold truncate">
            {student ? student.fullName : 'Student Profile'}
          </p>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close student profile"
            className="p-1.5 rounded-lg text-[#F5DABF] hover:bg-[#1B5450] transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-6 sm:p-8 space-y-6">
          {loading ? (
            <p className="text-sm text-[#5C403B] py-10 text-center">Loading student details...</p>
          ) : error ? (
            <p className="text-sm text-[#6C151E] py-10 text-center">{error}</p>
          ) : student ? (
            <>
              <div className="flex flex-col sm:flex-row items-start gap-5">
                <Avatar name={student.fullName} src={student.avatarUrl} size="xl" tone="bordeaux" />
                <div className="flex-1 min-w-0">
                  <h2 className="font-serif text-2xl sm:text-3xl font-bold text-[#6C151E]">
                    {student.fullName}
                  </h2>
                  <p className="mt-1 text-sm font-semibold text-[#0F3D3A]">
                    {student.collegeName}
                  </p>
                  <p className="mt-1 text-sm text-[#5C403B] tabular-nums">
                    {student.department} · Class of {student.graduationYear}
                    {student.collegeEmailVerified ? ' · Verified campus email' : ''}
                  </p>

                  <div className="mt-4 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => onStartChat(student.userId)}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0F3D3A] text-[#F5DABF] text-sm font-medium hover:bg-[#0A2B29] transition-colors cursor-pointer"
                    >
                      <MessageSquare className="h-4 w-4" />
                      Send Private Message
                    </button>
                    {student.linkedinUrl && (
                      <a
                        href={student.linkedinUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#0F3D3A] text-[#0F3D3A] text-sm font-medium hover:bg-[#0F3D3A] hover:text-[#F5DABF] transition-colors"
                      >
                        <ExternalLink className="h-4 w-4" />
                        LinkedIn
                      </a>
                    )}
                  </div>
                </div>
              </div>

              <div className="pt-5 border-t border-[#DFC09F] space-y-4">
                <div>
                  <h3 className="font-serif text-lg font-semibold text-[#0F3D3A]">
                    Career Interests
                  </h3>
                  <p className="mt-1 text-sm text-[#462A25]">
                    {student.careerInterests || 'Not added yet.'}
                  </p>
                </div>
                <div>
                  <h3 className="font-serif text-lg font-semibold text-[#0F3D3A]">About</h3>
                  <p className="mt-1 text-sm leading-relaxed text-[#462A25]">
                    {student.bio || 'This student has not added a short bio yet.'}
                  </p>
                </div>
              </div>

              <div className="pt-5 border-t border-[#DFC09F]">
                <div className="flex items-center gap-2 mb-3">
                  <Calendar className="h-4 w-4 text-[#6C151E]" />
                  <h3 className="font-serif text-lg font-semibold text-[#0F3D3A]">
                    Mentorship History Together
                  </h3>
                </div>
                {appointments.length === 0 ? (
                  <p className="text-sm text-[#5C403B]">
                    No confirmed sessions together yet.
                  </p>
                ) : (
                  <ul className="divide-y divide-[#E6CAAE]">
                    {appointments.map((a) => (
                      <li key={a.id} className="py-2.5 flex items-center justify-between gap-4 text-sm">
                        <div className="min-w-0">
                          <p className="font-medium text-[#2B1714] truncate">{a.topic}</p>
                          <p className="text-xs text-[#5C403B] tabular-nums">
                            {a.scheduledDate} · {a.startTime}–{a.endTime}
                          </p>
                        </div>
                        <span className="text-xs font-semibold text-[#0F3D3A] capitalize shrink-0">
                          {a.status}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
