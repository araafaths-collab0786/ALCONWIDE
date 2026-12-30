import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, CheckCircle2, ExternalLink, MessageSquare, X } from 'lucide-react';
import { apiRequest } from '../lib/api.ts';
import type { AlumnusSummary, AuthUser, AvailabilitySlot } from '../types.ts';
import { Avatar } from '../components/Avatar.tsx';
import { CareerTimeline } from '../components/CareerTimeline.tsx';

interface AlumniDetailModalProps {
  alumniUserId: number;
  currentUser: AuthUser;
  onClose: () => void;
  onStartChat: (targetUserId: number) => void;
  onRequestSent: () => void;
}

export function AlumniDetailModal({
  alumniUserId,
  currentUser,
  onClose,
  onStartChat,
  onRequestSent,
}: AlumniDetailModalProps) {
  const [alumnus, setAlumnus] = useState<AlumnusSummary | null>(null);
  const [slots, setSlots] = useState<AvailabilitySlot[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selectedSlotId, setSelectedSlotId] = useState<number | null>(null);
  const [topic, setTopic] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );

  const loadDetail = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiRequest<{
        alumnus: AlumnusSummary;
        slots: AvailabilitySlot[];
      }>(`/api/alumni/${alumniUserId}`);
      setAlumnus(data.alumnus);
      setSlots(data.slots);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load alumnus profile.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDetail();
  }, [alumniUserId]);

  const groupedSlots = useMemo(() => {
    const map = new Map<string, AvailabilitySlot[]>();
    for (const s of slots) {
      const list = map.get(s.slotDate) ?? [];
      list.push(s);
      map.set(s.slotDate, list);
    }
    return Array.from(map.entries());
  }, [slots]);

  const handleRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSlotId) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      await apiRequest('/api/appointments/requests', {
        method: 'POST',
        body: JSON.stringify({
          slotId: selectedSlotId,
          topic: topic.trim(),
          notes: notes.trim(),
        }),
      });
      setFeedback({
        type: 'success',
        text: 'Appointment request sent. You will be notified once the mentor responds.',
      });
      setTopic('');
      setNotes('');
      setSelectedSlotId(null);
      await loadDetail();
      onRequestSent();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not send appointment request.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0A2B29]/80 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Alumnus profile and booking"
    >
      <div className="bg-[#FAF0E4] border border-[#D5B290] rounded-2xl w-full max-w-4xl max-h-[92vh] overflow-hidden flex flex-col">
        {/* Top bar */}
        <div className="bg-[#0F3D3A] text-[#F5DABF] px-6 py-4 flex items-center justify-between gap-4">
          <p className="font-serif text-lg font-semibold truncate">
            {alumnus ? alumnus.fullName : 'Alumni Profile'}
          </p>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile"
            className="p-1.5 rounded-lg text-[#F5DABF] hover:bg-[#1B5450] transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-6 sm:p-8 space-y-10">
          {loading ? (
            <p className="text-sm text-[#5C403B] py-12 text-center">Loading profile...</p>
          ) : error ? (
            <div className="py-12 text-center">
              <p className="text-sm text-[#6C151E]">{error}</p>
            </div>
          ) : alumnus ? (
            <>
              {/* Profile Header */}
              <div className="flex flex-col sm:flex-row gap-6 items-start">
                <Avatar name={alumnus.fullName} src={alumnus.avatarUrl} size="xl" />
                <div className="flex-1 min-w-0">
                  <h2 className="font-serif text-3xl font-bold text-[#6C151E]">
                    {alumnus.fullName}
                  </h2>
                  <p className="mt-1 text-base font-semibold text-[#0F3D3A]">
                    {alumnus.currentJobRole} at {alumnus.currentCompany}
                  </p>
                  <p className="mt-1.5 text-sm text-[#5C403B] tabular-nums">
                    {alumnus.department} · Batch of {alumnus.graduationBatch} ·{' '}
                    {alumnus.yearsExperience} yrs experience
                  </p>
                  {alumnus.salaryPackage && (
                    <p className="mt-1 text-sm font-medium text-[#6C151E] tabular-nums">
                      Shared package: {alumnus.salaryPackage}
                    </p>
                  )}

                  <div className="mt-4 flex flex-wrap items-center gap-3">
                    {currentUser.role === 'student' && (
                      <button
                        type="button"
                        onClick={() => onStartChat(alumnus.userId)}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0F3D3A] text-[#F5DABF] text-sm font-medium hover:bg-[#0A2B29] transition-colors cursor-pointer"
                      >
                        <MessageSquare className="h-4 w-4" />
                        Send Private Message
                      </button>
                    )}
                    {alumnus.linkedinUrl && (
                      <a
                        href={alumnus.linkedinUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#0F3D3A] text-[#0F3D3A] text-sm font-medium hover:bg-[#0F3D3A] hover:text-[#F5DABF] transition-colors"
                      >
                        <ExternalLink className="h-4 w-4" />
                        LinkedIn Profile
                      </a>
                    )}
                  </div>
                </div>
              </div>

              {/* Bio & Skills */}
              <div className="pt-6 border-t border-[#DFC09F] grid grid-cols-1 md:grid-cols-12 gap-8">
                <div className="md:col-span-7">
                  <h3 className="font-serif text-xl font-semibold text-[#0F3D3A]">
                    Biography
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-[#462A25]">
                    {alumnus.bio || 'This mentor has not added a biography yet.'}
                  </p>
                </div>
                <div className="md:col-span-5">
                  <h3 className="font-serif text-xl font-semibold text-[#0F3D3A]">
                    Skills &amp; Expertise
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-[#462A25]">
                    {alumnus.skills.length > 0
                      ? alumnus.skills.join(' · ')
                      : 'No skills listed yet.'}
                  </p>
                </div>
              </div>

              {/* Unique Feature A: Career Journey Timeline */}
              <div className="pt-6 border-t border-[#DFC09F]">
                <h3 className="font-serif text-xl font-semibold text-[#0F3D3A] mb-5">
                  Career Journey
                </h3>
                <CareerTimeline milestones={alumnus.milestones ?? []} />
              </div>

              {/* Availability & Booking */}
              {currentUser.role === 'student' && (
                <div className="pt-6 border-t border-[#DFC09F]">
                  <div className="flex items-center gap-2 mb-4">
                    <Calendar className="h-5 w-5 text-[#6C151E]" />
                    <h3 className="font-serif text-xl font-semibold text-[#6C151E]">
                      Book a One-to-One Appointment
                    </h3>
                  </div>

                  {feedback && (
                    <div
                      className={`mb-5 flex items-center gap-2 text-sm px-4 py-3 rounded-lg ${
                        feedback.type === 'success'
                          ? 'bg-[#0F3D3A]/10 text-[#0F3D3A]'
                          : 'bg-[#6C151E]/10 text-[#6C151E]'
                      }`}
                    >
                      {feedback.type === 'success' && <CheckCircle2 className="h-4 w-4 shrink-0" />}
                      <span>{feedback.text}</span>
                    </div>
                  )}

                  {groupedSlots.length === 0 ? (
                    <p className="text-sm text-[#5C403B]">
                      No upcoming time slots posted yet. You can still send a private message for
                      career guidance.
                    </p>
                  ) : (
                    <div className="space-y-5">
                      {groupedSlots.map(([dateStr, daySlots]) => (
                        <div key={dateStr}>
                          <p className="text-sm font-semibold text-[#0F3D3A] mb-2 tabular-nums">
                            {dateStr}
                          </p>
                          <div className="flex flex-wrap gap-2.5">
                            {daySlots.map((slot) => {
                              const isSelected = selectedSlotId === slot.id;
                              const disabled =
                                slot.isBooked || Boolean(slot.isUnavailable) || slot.requestedByMe;
                              return (
                                <button
                                  key={slot.id}
                                  type="button"
                                  disabled={disabled}
                                  onClick={() => setSelectedSlotId(slot.id)}
                                  className={`px-4 py-2 rounded-lg text-xs font-medium border transition-colors tabular-nums ${
                                    slot.isBooked
                                      ? 'border-[#D9BFA6] bg-[#EFE2D4] text-[#8E7068] line-through cursor-not-allowed'
                                      : slot.isUnavailable
                                        ? 'border-[#D9BFA6] bg-[#F2E5D8] text-[#8E7068] cursor-not-allowed'
                                        : slot.requestedByMe
                                          ? 'border-[#0F3D3A]/40 bg-[#0F3D3A]/10 text-[#0F3D3A] cursor-not-allowed'
                                          : isSelected
                                            ? 'border-[#6C151E] bg-[#6C151E] text-[#F5DABF] cursor-pointer'
                                            : 'border-[#0F3D3A]/50 bg-white/70 text-[#0F3D3A] hover:border-[#6C151E] hover:text-[#6C151E] cursor-pointer'
                                  }`}
                                >
                                  {slot.startTime}–{slot.endTime}
                                  {slot.isBooked
                                    ? ' (Booked)'
                                    : slot.isUnavailable
                                      ? ' (Unavailable)'
                                      : slot.requestedByMe
                                        ? ' (Pending)'
                                        : ''}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ))}

                      {selectedSlotId && (
                        <form
                          onSubmit={handleRequestSubmit}
                          className="mt-6 bg-[#FBF3EA] border border-[#D8B693] rounded-xl p-5 space-y-4"
                        >
                          <p className="text-sm font-semibold text-[#0F3D3A]">
                            Request selected slot
                          </p>
                          <div>
                            <label className="block text-xs font-medium text-[#2B1714] mb-1">
                              Discussion Topic
                            </label>
                            <input
                              type="text"
                              required
                              minLength={3}
                              value={topic}
                              onChange={(e) => setTopic(e.target.value)}
                              placeholder="e.g., System design interview prep & resume review"
                              className="w-full rounded-lg border border-[#CFA985] bg-white/90 px-3.5 py-2 text-sm"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-[#2B1714] mb-1">
                              Note for mentor (optional)
                            </label>
                            <textarea
                              rows={2}
                              value={notes}
                              onChange={(e) => setNotes(e.target.value)}
                              placeholder="Share what you hope to learn in this call..."
                              className="w-full rounded-lg border border-[#CFA985] bg-white/90 px-3.5 py-2 text-sm"
                            />
                          </div>
                          <div className="flex items-center gap-3">
                            <button
                              type="submit"
                              disabled={submitting}
                              className="px-5 py-2.5 rounded-lg bg-[#6C151E] text-[#F5DABF] text-sm font-semibold hover:bg-[#520F16] disabled:opacity-60 transition-colors cursor-pointer"
                            >
                              {submitting ? 'Sending request...' : 'Send Appointment Request'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setSelectedSlotId(null)}
                              className="px-4 py-2.5 rounded-lg text-sm font-medium text-[#5C403B] hover:text-[#2B1714] cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        </form>
                      )}
                    </div>
                  )}
                </div>
              )}
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
