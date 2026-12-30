import React, { useEffect, useState } from 'react';
import { Calendar, CheckCircle2, MessageSquare, Pencil, Trash2, Video, X } from 'lucide-react';
import { apiRequest } from '../lib/api.ts';
import { useAuth } from '../context/AuthContext.tsx';
import type {
  AppointmentRequestItem,
  AuthUser,
  AvailabilitySlot,
  ConfirmedAppointmentItem,
  NotificationItem,
} from '../types.ts';
import { Avatar } from '../components/Avatar.tsx';
import { StudentDetailModal } from '../components/StudentDetailModal.tsx';
import { AlumniDetailModal } from './AlumniDetailModal.tsx';

interface AppointmentsPageProps {
  user: AuthUser;
  onJoinVideo: (appointmentId: number) => void;
  onStartChat: (targetUserId: number) => void;
}

const STATUS_LABEL: Record<string, { label: string; colorClass: string }> = {
  pending: { label: 'Pending', colorClass: 'text-[#8B5A00]' },
  confirmed: { label: 'Confirmed', colorClass: 'text-[#0F3D3A]' },
  rejected: { label: 'Rejected', colorClass: 'text-[#6C151E]' },
  cancelled: { label: 'Cancelled', colorClass: 'text-[#705049]' },
  completed: { label: 'Completed', colorClass: 'text-[#0F3D3A]' },
};

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function AppointmentsPage({
  user,
  onJoinVideo,
  onStartChat,
}: AppointmentsPageProps) {
  const { socket, setUnreadNotifications } = useAuth();
  const isAlumni = user.role === 'alumni';

  const [tab, setTab] = useState<'schedule' | 'requests' | 'availability' | 'notifications'>(
    'schedule',
  );
  const [requests, setRequests] = useState<AppointmentRequestItem[]>([]);
  const [confirmed, setConfirmed] = useState<ConfirmedAppointmentItem[]>([]);
  const [mySlots, setMySlots] = useState<AvailabilitySlot[]>([]);
  const [notifs, setNotifs] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );

  // Alumni availability creation form
  const [slotDate, setSlotDate] = useState(todayIso());
  const [draftTimes, setDraftTimes] = useState<Array<{ startTime: string; endTime: string }>>([
    { startTime: '10:00', endTime: '10:45' },
  ]);
  const [editingSlotId, setEditingSlotId] = useState<number | null>(null);
  const [editSlotForm, setEditSlotForm] = useState({
    slotDate: todayIso(),
    startTime: '10:00',
    endTime: '10:45',
  });
  const [requestStatusFilter, setRequestStatusFilter] = useState<
    'all' | 'pending' | 'confirmed' | 'rejected' | 'cancelled' | 'completed'
  >('all');

  // Student reschedule modal
  const [rescheduleTarget, setRescheduleTarget] = useState<ConfirmedAppointmentItem | null>(null);
  const [rescheduleSlots, setRescheduleSlots] = useState<AvailabilitySlot[]>([]);
  const [selectedNewSlotId, setSelectedNewSlotId] = useState<number | null>(null);

  // Connected profile detail modals
  const [profileStudentId, setProfileStudentId] = useState<number | null>(null);
  const [profileAlumnusId, setProfileAlumnusId] = useState<number | null>(null);

  const loadAll = async () => {
    try {
      const tzOffset = new Date().getTimezoneOffset();
      const [apptRes, notifRes] = await Promise.all([
        apiRequest<{
          requests: AppointmentRequestItem[];
          confirmed: ConfirmedAppointmentItem[];
        }>(`/api/appointments?tzOffset=${tzOffset}`),
        apiRequest<{ notifications: NotificationItem[] }>('/api/notifications'),
      ]);
      setRequests(apptRes.requests);
      setConfirmed(apptRes.confirmed);
      setNotifs(notifRes.notifications);
      if (isAlumni) {
        const slotRes = await apiRequest<{ slots: AvailabilitySlot[] }>('/api/availability/mine');
        setMySlots(slotRes.slots);
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to load appointments.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [isAlumni]);

  useEffect(() => {
    if (!socket) return;
    const handleUpdate = () => {
      loadAll();
    };
    socket.on('appointment:updated', handleUpdate);
    socket.on('notification:new', handleUpdate);
    return () => {
      socket.off('appointment:updated', handleUpdate);
      socket.off('notification:new', handleUpdate);
    };
  }, [socket, isAlumni]);

  const handleMarkNotificationsRead = async () => {
    await apiRequest('/api/notifications/read-all', { method: 'POST' });
    setUnreadNotifications(0);
    setNotifs((prev) => prev.map((n) => ({ ...n, isRead: true })));
  };

  const handleAccept = async (requestId: number) => {
    setFeedback(null);
    try {
      await apiRequest(`/api/appointments/requests/${requestId}/accept`, { method: 'POST' });
      setFeedback({
        type: 'success',
        text: 'Appointment confirmed. This time slot is now automatically blocked.',
      });
      await loadAll();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to confirm appointment.',
      });
    }
  };

  const handleReject = async (requestId: number) => {
    setFeedback(null);
    try {
      await apiRequest(`/api/appointments/requests/${requestId}/reject`, { method: 'POST' });
      setFeedback({ type: 'success', text: 'Appointment request declined.' });
      await loadAll();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to decline request.',
      });
    }
  };

  const handleCancel = async (appointmentId: number) => {
    setFeedback(null);
    try {
      await apiRequest(`/api/appointments/${appointmentId}/cancel`, { method: 'POST' });
      setFeedback({
        type: 'success',
        text: 'Appointment cancelled and the time slot has been released.',
      });
      await loadAll();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to cancel appointment.',
      });
    }
  };

  const handleComplete = async (appointmentId: number) => {
    setFeedback(null);
    try {
      await apiRequest(`/api/appointments/${appointmentId}/complete`, { method: 'POST' });
      setFeedback({ type: 'success', text: 'Marked appointment as completed.' });
      await loadAll();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to update appointment.',
      });
    }
  };

  const openReschedule = async (appt: ConfirmedAppointmentItem) => {
    setRescheduleTarget(appt);
    setSelectedNewSlotId(null);
    try {
      const detail = await apiRequest<{ slots: AvailabilitySlot[] }>(
        `/api/alumni/${appt.alumniUserId}`,
      );
      setRescheduleSlots(detail.slots.filter((s) => !s.isBooked && !s.isUnavailable));
    } catch {
      setRescheduleSlots([]);
    }
  };

  const submitReschedule = async () => {
    if (!rescheduleTarget || !selectedNewSlotId) return;
    setFeedback(null);
    try {
      await apiRequest(`/api/appointments/${rescheduleTarget.id}/reschedule`, {
        method: 'POST',
        body: JSON.stringify({ newSlotId: selectedNewSlotId }),
      });
      setRescheduleTarget(null);
      setFeedback({
        type: 'success',
        text: 'Reschedule request sent to your mentor.',
      });
      await loadAll();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to reschedule.',
      });
    }
  };

  const handleSaveSlots = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      const res = await apiRequest<{ createdCount: number }>('/api/availability', {
        method: 'POST',
        body: JSON.stringify({ slotDate, slots: draftTimes }),
      });
      setFeedback({
        type: 'success',
        text: `Added ${res.createdCount} availability slot${res.createdCount === 1 ? '' : 's'}.`,
      });
      await loadAll();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not save availability slots.',
      });
    }
  };

  const handleDeleteSlot = async (slotId: number) => {
    setFeedback(null);
    try {
      await apiRequest(`/api/availability/${slotId}`, { method: 'DELETE' });
      setFeedback({ type: 'success', text: 'Availability slot removed.' });
      await loadAll();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not delete slot.',
      });
    }
  };

  const handleToggleUnavailable = async (slot: AvailabilitySlot) => {
    setFeedback(null);
    try {
      await apiRequest(`/api/availability/${slot.id}`, {
        method: 'PUT',
        body: JSON.stringify({ isUnavailable: !slot.isUnavailable }),
      });
      setFeedback({
        type: 'success',
        text: slot.isUnavailable
          ? 'Slot is now available for student bookings.'
          : 'Slot marked unavailable. Students cannot book it.',
      });
      await loadAll();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not update slot availability.',
      });
    }
  };

  const handleStartEditSlot = (slot: AvailabilitySlot) => {
    setEditingSlotId(slot.id);
    setEditSlotForm({
      slotDate: slot.slotDate,
      startTime: slot.startTime,
      endTime: slot.endTime,
    });
  };

  const handleSaveEditSlot = async (slotId: number) => {
    setFeedback(null);
    try {
      await apiRequest(`/api/availability/${slotId}`, {
        method: 'PUT',
        body: JSON.stringify(editSlotForm),
      });
      setEditingSlotId(null);
      setFeedback({ type: 'success', text: 'Availability slot updated.' });
      await loadAll();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not update slot.',
      });
    }
  };

  const pendingCount = requests.filter((r) => r.status === 'pending').length;
  const unreadCount = notifs.filter((n) => !n.isRead).length;
  const filteredRequests =
    requestStatusFilter === 'all'
      ? requests
      : requests.filter((r) => r.status === requestStatusFilter);

  return (
    <section className="max-w-7xl mx-auto px-5 sm:px-8 py-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-[#0F3D3A]">
            {isAlumni ? 'Mentor Schedule' : 'Mentorship Sessions'}
          </p>
          <h1 className="mt-1 font-serif text-3xl sm:text-4xl font-bold text-[#6C151E]">
            My Appointments
          </h1>
        </div>

        {/* Segmented tabs */}
        <div className="flex flex-wrap gap-1.5 p-1 bg-[#EED3B7] rounded-lg">
          {[
            { id: 'schedule', label: 'Schedule' },
            {
              id: 'requests',
              label: `Requests${pendingCount > 0 ? ` (${pendingCount})` : ''}`,
            },
            ...(isAlumni ? [{ id: 'availability', label: 'Availability' }] : []),
            {
              id: 'notifications',
              label: `Notifications${unreadCount > 0 ? ` (${unreadCount})` : ''}`,
            },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id as typeof tab);
                if (item.id === 'notifications' && unreadCount > 0) {
                  handleMarkNotificationsRead();
                }
              }}
              className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                tab === item.id
                  ? 'bg-[#0F3D3A] text-[#F5DABF]'
                  : 'text-[#2B1714] hover:bg-[#E7C6A4]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {feedback && (
        <div
          className={`mt-6 flex items-center gap-2 text-sm px-4 py-3 rounded-lg ${
            feedback.type === 'success'
              ? 'bg-[#0F3D3A]/10 text-[#0F3D3A]'
              : 'bg-[#6C151E]/10 text-[#6C151E]'
          }`}
        >
          {feedback.type === 'success' && <CheckCircle2 className="h-4 w-4 shrink-0" />}
          <span>{feedback.text}</span>
        </div>
      )}

      {loading ? (
        <p className="py-12 text-sm text-[#5C403B]">Loading your schedule...</p>
      ) : tab === 'schedule' ? (
        <div className="mt-8 space-y-5">
          {confirmed.length === 0 ? (
            <div className="bg-[#FAF0E4] border border-[#D8B693] rounded-2xl p-12 text-center">
              <Calendar className="h-8 w-8 mx-auto text-[#0F3D3A]/60 mb-3" />
              <h2 className="font-serif text-2xl font-semibold text-[#0F3D3A]">
                No scheduled meetings yet
              </h2>
              <p className="mt-2 text-sm text-[#5C403B]">
                {isAlumni
                  ? 'Confirmed student sessions will appear here with video call rooms.'
                  : 'Book an open slot with a mentor to see your upcoming video calls here.'}
              </p>
            </div>
          ) : (
            confirmed.map((appt) => {
              const statusMeta = STATUS_LABEL[appt.status] ?? STATUS_LABEL['confirmed'];
              const counterpartId = isAlumni ? appt.studentUserId : appt.alumniUserId;
              return (
                <article
                  key={appt.id}
                  className="bg-[#FBF3EA] border border-[#D8B693] rounded-2xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6"
                >
                  <div className="flex items-start gap-4 min-w-0">
                    <Avatar name={appt.counterpartName} src={appt.counterpartAvatar} size="md" />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                        <button
                          type="button"
                          onClick={() =>
                            isAlumni
                              ? setProfileStudentId(appt.studentUserId)
                              : setProfileAlumnusId(appt.alumniUserId)
                          }
                          className="font-serif text-xl font-semibold text-[#2B1714] hover:text-[#6C151E] hover:underline text-left cursor-pointer"
                        >
                          {appt.counterpartName}
                        </button>
                        <span className={`text-xs font-semibold ${statusMeta.colorClass}`}>
                          {statusMeta.label}
                        </span>
                      </div>
                      <p className="mt-1 text-sm font-medium text-[#0F3D3A]">{appt.topic}</p>
                      <p className="mt-1 text-xs text-[#5C403B] tabular-nums">
                        {appt.scheduledDate} · {appt.startTime}–{appt.endTime} ·{' '}
                        {appt.counterpartDepartment}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    {appt.status === 'confirmed' && (
                      <>
                        <button
                          type="button"
                          onClick={() => onJoinVideo(appt.id)}
                          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                            appt.canJoinVideo
                              ? 'bg-[#6C151E] text-[#F5DABF] hover:bg-[#520F16]'
                              : 'border border-[#0F3D3A]/40 text-[#0F3D3A] hover:bg-[#0F3D3A] hover:text-[#F5DABF]'
                          }`}
                        >
                          <Video className="h-3.5 w-3.5" />
                          {appt.canJoinVideo ? 'Join Video Call' : 'Video Room Details'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleComplete(appt.id)}
                          className="px-3.5 py-2 rounded-lg border border-[#0F3D3A] text-[#0F3D3A] text-xs font-medium hover:bg-[#0F3D3A] hover:text-[#F5DABF] transition-colors cursor-pointer whitespace-nowrap"
                        >
                          Mark Completed
                        </button>
                        {!isAlumni && (
                          <button
                            type="button"
                            onClick={() => openReschedule(appt)}
                            className="px-3.5 py-2 rounded-lg border border-[#CFA985] text-[#2B1714] text-xs font-medium hover:border-[#6C151E] cursor-pointer whitespace-nowrap"
                          >
                            Reschedule
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleCancel(appt.id)}
                          className="px-3.5 py-2 rounded-lg text-xs font-medium text-[#6C151E] hover:bg-[#6C151E]/10 cursor-pointer whitespace-nowrap"
                        >
                          Cancel
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => onStartChat(counterpartId)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#CFA985] text-[#0F3D3A] text-xs font-medium hover:border-[#0F3D3A] cursor-pointer whitespace-nowrap"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      Message
                    </button>
                  </div>
                </article>
              );
            })
          )}
        </div>
      ) : tab === 'requests' ? (
        <div className="mt-8 space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'pending', label: 'Pending' },
                { id: 'confirmed', label: 'Confirmed' },
                { id: 'rejected', label: 'Rejected' },
                { id: 'cancelled', label: 'Cancelled' },
                { id: 'completed', label: 'Completed' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setRequestStatusFilter(f.id)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                  requestStatusFilter === f.id
                    ? 'bg-[#6C151E] border-[#6C151E] text-[#F5DABF]'
                    : 'bg-[#FBF3EA] border-[#D8B693] text-[#4A2527] hover:border-[#0F3D3A]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {filteredRequests.length === 0 ? (
            <div className="bg-[#FAF0E4] border border-[#D8B693] rounded-2xl p-12 text-center">
              <p className="font-serif text-xl font-semibold text-[#0F3D3A]">
                {requests.length === 0
                  ? 'No appointment requests yet'
                  : `No ${requestStatusFilter} requests found`}
              </p>
            </div>
          ) : (
            filteredRequests.map((req) => {
              const statusMeta = STATUS_LABEL[req.status] ?? STATUS_LABEL['pending'];
              return (
                <article
                  key={req.id}
                  className="bg-[#FBF3EA] border border-[#D8B693] rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5"
                >
                  <div className="flex items-start gap-4 min-w-0">
                    <Avatar name={req.counterpartName} src={req.counterpartAvatar} size="md" />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-baseline gap-x-3">
                        <button
                          type="button"
                          onClick={() =>
                            isAlumni
                              ? setProfileStudentId(req.studentUserId)
                              : setProfileAlumnusId(req.alumniUserId)
                          }
                          className="font-serif text-xl font-semibold text-[#2B1714] hover:text-[#6C151E] hover:underline text-left cursor-pointer"
                        >
                          {req.counterpartName}
                        </button>
                        <span className={`text-xs font-semibold ${statusMeta.colorClass}`}>
                          {statusMeta.label}
                        </span>
                      </div>
                      <p className="mt-1 text-sm font-medium text-[#0F3D3A]">{req.topic}</p>
                      <p className="mt-0.5 text-xs text-[#5C403B] tabular-nums">
                        {req.slotDate} · {req.startTime}–{req.endTime} · {req.counterpartDepartment}
                      </p>
                      {req.notes && (
                        <p className="mt-2 text-xs text-[#462A25] leading-relaxed">
                          “{req.notes}”
                        </p>
                      )}
                    </div>
                  </div>

                  {isAlumni && req.status === 'pending' && (
                    <div className="flex items-center gap-2.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleAccept(req.id)}
                        className="px-4 py-2 rounded-lg bg-[#0F3D3A] text-[#F5DABF] text-xs font-semibold hover:bg-[#0A2B29] transition-colors cursor-pointer"
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReject(req.id)}
                        className="px-4 py-2 rounded-lg border border-[#6C151E] text-[#6C151E] text-xs font-semibold hover:bg-[#6C151E] hover:text-[#F5DABF] transition-colors cursor-pointer"
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>
      ) : tab === 'availability' && isAlumni ? (
        <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Add slots form */}
          <form
            onSubmit={handleSaveSlots}
            className="lg:col-span-5 bg-[#FAF0E4] border border-[#D8B693] rounded-2xl p-6 space-y-5"
          >
            <h2 className="font-serif text-2xl font-semibold text-[#6C151E]">
              Add Available Slots
            </h2>
            <div>
              <label className="block text-sm font-medium text-[#2B1714] mb-1.5">Date</label>
              <input
                type="date"
                required
                value={slotDate}
                min={todayIso()}
                onChange={(e) => setSlotDate(e.target.value)}
                className="w-full rounded-lg border border-[#CFA985] bg-white/85 px-3.5 py-2 text-sm tabular-nums"
              />
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-[#2B1714]">Time Slots</span>
                <button
                  type="button"
                  onClick={() =>
                    setDraftTimes([...draftTimes, { startTime: '14:00', endTime: '14:45' }])
                  }
                  className="text-xs font-semibold text-[#0F3D3A] hover:underline cursor-pointer"
                >
                  + Add another time
                </button>
              </div>
              {draftTimes.map((t, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="time"
                    required
                    value={t.startTime}
                    onChange={(e) => {
                      const next = [...draftTimes];
                      next[idx] = { ...next[idx], startTime: e.target.value };
                      setDraftTimes(next);
                    }}
                    className="flex-1 rounded-lg border border-[#CFA985] bg-white/85 px-2.5 py-2 text-sm tabular-nums"
                  />
                  <span className="text-xs text-[#5C403B]">to</span>
                  <input
                    type="time"
                    required
                    value={t.endTime}
                    onChange={(e) => {
                      const next = [...draftTimes];
                      next[idx] = { ...next[idx], endTime: e.target.value };
                      setDraftTimes(next);
                    }}
                    className="flex-1 rounded-lg border border-[#CFA985] bg-white/85 px-2.5 py-2 text-sm tabular-nums"
                  />
                  {draftTimes.length > 1 && (
                    <button
                      type="button"
                      aria-label="Remove time row"
                      onClick={() => setDraftTimes(draftTimes.filter((_, i) => i !== idx))}
                      className="p-2 text-[#6C151E] hover:bg-[#6C151E]/10 rounded-lg cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded-lg bg-[#6C151E] text-[#F5DABF] text-sm font-semibold hover:bg-[#520F16] transition-colors cursor-pointer"
            >
              Save Availability
            </button>
          </form>

          {/* Existing slots */}
          <div className="lg:col-span-7 bg-[#FBF3EA] border border-[#D8B693] rounded-2xl p-6">
            <h2 className="font-serif text-2xl font-semibold text-[#0F3D3A]">
              Your Posted Slots ({mySlots.length})
            </h2>
            <p className="mt-1 text-xs text-[#5C403B]">
              Booked slots are locked automatically so multiple students cannot reserve the same time.
            </p>
            <div className="mt-5 divide-y divide-[#E6CAAE]">
              {mySlots.length === 0 ? (
                <p className="py-6 text-sm text-[#5C403B]">No availability slots posted yet.</p>
              ) : (
                mySlots.map((slot) => (
                  <div key={slot.id} className="py-3.5 space-y-3">
                    {editingSlotId === slot.id ? (
                      <div className="bg-[#FAF0E4] border border-[#CFA985] rounded-xl p-4 space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          <input
                            type="date"
                            value={editSlotForm.slotDate}
                            min={todayIso()}
                            onChange={(e) =>
                              setEditSlotForm({ ...editSlotForm, slotDate: e.target.value })
                            }
                            className="rounded-lg border border-[#CFA985] bg-white/90 px-3 py-2 text-xs tabular-nums"
                          />
                          <input
                            type="time"
                            value={editSlotForm.startTime}
                            onChange={(e) =>
                              setEditSlotForm({ ...editSlotForm, startTime: e.target.value })
                            }
                            className="rounded-lg border border-[#CFA985] bg-white/90 px-3 py-2 text-xs tabular-nums"
                          />
                          <input
                            type="time"
                            value={editSlotForm.endTime}
                            onChange={(e) =>
                              setEditSlotForm({ ...editSlotForm, endTime: e.target.value })
                            }
                            className="rounded-lg border border-[#CFA985] bg-white/90 px-3 py-2 text-xs tabular-nums"
                          />
                        </div>
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingSlotId(null)}
                            className="px-3 py-1.5 rounded-lg text-xs font-medium text-[#5C403B] hover:bg-[#EED3B7] cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveEditSlot(slot.id)}
                            className="px-3.5 py-1.5 rounded-lg bg-[#0F3D3A] text-[#F5DABF] text-xs font-semibold hover:bg-[#0A2B29] cursor-pointer"
                          >
                            Save Changes
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <p
                            className={`text-sm font-semibold tabular-nums ${
                              slot.isUnavailable ? 'text-[#8E7068] line-through' : 'text-[#2B1714]'
                            }`}
                          >
                            {slot.slotDate} · {slot.startTime}–{slot.endTime}
                          </p>
                          {slot.isBooked && slot.booking ? (
                            <p className="text-xs text-[#6C151E] mt-0.5">
                              Booked by {slot.booking.studentName} · {slot.booking.topic}
                            </p>
                          ) : slot.isUnavailable ? (
                            <p className="text-xs text-[#8B5A00] mt-0.5">
                              Marked unavailable (hidden from new bookings)
                            </p>
                          ) : (
                            <p className="text-xs text-[#0F3D3A] mt-0.5">Available for booking</p>
                          )}
                        </div>
                        {!slot.isBooked && (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleToggleUnavailable(slot)}
                              className="px-3 py-1.5 rounded-lg border border-[#CFA985] text-[11px] font-semibold text-[#2B1714] hover:border-[#0F3D3A] hover:text-[#0F3D3A] transition-colors cursor-pointer"
                            >
                              {slot.isUnavailable ? 'Mark Available' : 'Mark Unavailable'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleStartEditSlot(slot)}
                              aria-label="Edit slot"
                              className="p-2 rounded-lg text-[#0F3D3A] hover:bg-[#0F3D3A]/10 transition-colors cursor-pointer"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteSlot(slot.id)}
                              aria-label="Delete slot"
                              className="p-2 rounded-lg text-[#6C151E] hover:bg-[#6C151E]/10 transition-colors cursor-pointer"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="mt-8 bg-[#FBF3EA] border border-[#D8B693] rounded-2xl divide-y divide-[#E6CAAE]">
          {notifs.length === 0 ? (
            <p className="p-10 text-center text-sm text-[#5C403B]">No notifications yet.</p>
          ) : (
            notifs.map((n) => (
              <div key={n.id} className="p-5 flex items-start justify-between gap-4">
                <div>
                  <h3 className="text-sm font-semibold text-[#0F3D3A]">{n.title}</h3>
                  <p className="mt-1 text-sm text-[#4E332D]">{n.body}</p>
                </div>
                <span className="text-[11px] text-[#705049] whitespace-nowrap tabular-nums">
                  {new Date(n.createdAt).toLocaleDateString()}
                </span>
              </div>
            ))
          )}
        </div>
      )}

      {/* Student Reschedule Modal */}
      {rescheduleTarget && (
        <div
          className="fixed inset-0 z-50 bg-[#0A2B29]/80 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-[#FAF0E4] border border-[#D5B290] rounded-2xl p-6 max-w-md w-full space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-xl font-semibold text-[#6C151E]">
                Reschedule Session
              </h3>
              <button
                type="button"
                onClick={() => setRescheduleTarget(null)}
                className="p-1 text-[#5C403B] hover:text-[#2B1714] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="text-xs text-[#5C403B]">
              Pick another available time slot with {rescheduleTarget.counterpartName}.
            </p>
            <div className="flex flex-wrap gap-2 max-h-56 overflow-y-auto">
              {rescheduleSlots.length === 0 ? (
                <p className="text-sm text-[#5C403B]">No other open slots right now.</p>
              ) : (
                rescheduleSlots.map((slot) => (
                  <button
                    key={slot.id}
                    type="button"
                    onClick={() => setSelectedNewSlotId(slot.id)}
                    className={`px-3 py-2 rounded-lg text-xs font-medium border tabular-nums cursor-pointer ${
                      selectedNewSlotId === slot.id
                        ? 'bg-[#6C151E] border-[#6C151E] text-[#F5DABF]'
                        : 'border-[#0F3D3A]/40 text-[#0F3D3A] bg-white/80'
                    }`}
                  >
                    {slot.slotDate} · {slot.startTime}
                  </button>
                ))
              )}
            </div>
            <button
              type="button"
              disabled={!selectedNewSlotId}
              onClick={submitReschedule}
              className="w-full py-2.5 rounded-lg bg-[#6C151E] text-[#F5DABF] text-sm font-semibold disabled:opacity-50 cursor-pointer"
            >
              Send Reschedule Request
            </button>
          </div>
        </div>
      )}

      {profileStudentId !== null && (
        <StudentDetailModal
          studentUserId={profileStudentId}
          onClose={() => setProfileStudentId(null)}
          onStartChat={(id) => {
            setProfileStudentId(null);
            onStartChat(id);
          }}
        />
      )}

      {profileAlumnusId !== null && (
        <AlumniDetailModal
          alumniUserId={profileAlumnusId}
          currentUser={user}
          onClose={() => setProfileAlumnusId(null)}
          onStartChat={(id) => {
            setProfileAlumnusId(null);
            onStartChat(id);
          }}
          onRequestSent={() => {
            loadAll();
          }}
        />
      )}
    </section>
  );
}
