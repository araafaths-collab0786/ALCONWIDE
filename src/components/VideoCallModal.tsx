import { useEffect, useState } from 'react';
import { ExternalLink, Video, X } from 'lucide-react';
import { apiRequest } from '../lib/api.ts';

interface MeetingDetails {
  meetingRoomId: string;
  joinUrl: string;
  scheduledDate: string;
  startTime: string;
  endTime: string;
  topic: string;
  counterpartName: string;
  windowState: 'active' | 'upcoming' | 'ended';
  canJoin: boolean;
}

interface VideoCallModalProps {
  appointmentId: number;
  userDisplayName: string;
  onClose: () => void;
}

export function VideoCallModal({
  appointmentId,
  userDisplayName,
  onClose,
}: VideoCallModalProps) {
  const [meeting, setMeeting] = useState<MeetingDetails | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    const tzOffset = new Date().getTimezoneOffset();
    apiRequest<MeetingDetails>(`/api/appointments/${appointmentId}/meeting?tzOffset=${tzOffset}`)
      .then((data) => {
        if (!cancelled) setMeeting(data);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to open video call.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [appointmentId]);

  const jitsiSrc = meeting
    ? `${meeting.joinUrl}#userInfo.displayName=${encodeURIComponent(userDisplayName)}&config.prejoinPageEnabled=true`
    : '';

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0A2B29]/85 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Scheduled mentorship video call"
    >
      <div className="bg-[#FBF3EA] border border-[#D5B290] rounded-2xl w-full max-w-5xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="bg-[#0F3D3A] text-[#F5DABF] px-6 py-4 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="font-serif text-xl font-semibold truncate">
              {meeting ? `Session with ${meeting.counterpartName}` : 'Video Mentorship Room'}
            </h2>
            {meeting && (
              <p className="text-xs text-[#F5DABF]/80 tabular-nums mt-0.5">
                {meeting.topic} · {meeting.scheduledDate} · {meeting.startTime}–{meeting.endTime}
              </p>
            )}
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {meeting && meeting.canJoin && (
              <a
                href={meeting.joinUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-[#F5DABF]/40 text-[#F5DABF] hover:bg-[#1B5450] transition-colors whitespace-nowrap"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Open in New Tab
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#6C151E] text-[#F5DABF] hover:bg-[#520F16] transition-colors cursor-pointer whitespace-nowrap"
            >
              <X className="h-4 w-4" />
              Leave Room
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 bg-[#2B1714] min-h-[420px] flex items-center justify-center">
          {loading ? (
            <p className="text-sm text-[#F5DABF]">Verifying meeting room access...</p>
          ) : error ? (
            <div className="p-8 text-center max-w-md text-[#F5DABF]">
              <p className="font-serif text-xl font-semibold">Unable to join room</p>
              <p className="mt-2 text-sm text-[#F5DABF]/80">{error}</p>
            </div>
          ) : meeting && meeting.canJoin ? (
            <iframe
              src={jitsiSrc}
              title={`Mentorship call with ${meeting.counterpartName}`}
              allow="camera; microphone; fullscreen; display-capture; autoplay"
              className="w-full h-[540px] border-0"
            />
          ) : meeting ? (
            <div className="p-10 text-center max-w-lg text-[#F5DABF]">
              <Video className="h-10 w-10 mx-auto text-[#F5DABF]/70 mb-4" />
              <h3 className="font-serif text-2xl font-semibold">
                {meeting.windowState === 'upcoming'
                  ? 'Call opens 15 minutes before start'
                  : 'Scheduled call period has ended'}
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-[#F5DABF]/80 tabular-nums">
                Scheduled for {meeting.scheduledDate} from {meeting.startTime} to {meeting.endTime}.
                For your privacy, only the two participants can enter during the scheduled window.
              </p>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
