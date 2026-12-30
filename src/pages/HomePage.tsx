import React, { useCallback, useEffect, useState } from 'react';
import { ArrowRight, Building2, CheckCircle2, Mail, MapPin, Plus } from 'lucide-react';
import { apiRequest } from '../lib/api.ts';
import type { AlumnusSummary, AppPage, AuthUser, CollegeOption } from '../types.ts';
import { Avatar } from '../components/Avatar.tsx';
import { AddCollegeModal } from '../components/AddCollegeModal.tsx';

interface HomePageProps {
  user: AuthUser | null;
  onNavigate: (page: AppPage, sectionId?: string) => void;
  onSelectAlumniFromHome: (userId: number) => void;
  onOpenBecomeMentor: () => void;
}

interface ShowcaseResponse {
  colleges?: CollegeOption[];
  scopedCollegeName?: string | null;
  featuredAlumni: AlumnusSummary[];
  counts: {
    alumniCount: number;
    collegeCount: number;
    openSlotsCount: number;
  };
}

export function HomePage({
  user,
  onNavigate,
  onSelectAlumniFromHome,
  onOpenBecomeMentor,
}: HomePageProps) {
  const [showcase, setShowcase] = useState<ShowcaseResponse | null>(null);
  const [contactForm, setContactForm] = useState({
    name: '',
    email: '',
    subject: '',
    message: '',
  });
  const [contactSubmitting, setContactSubmitting] = useState(false);
  const [contactStatus, setContactStatus] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const [showAddCollege, setShowAddCollege] = useState(false);
  const [collegeAddedNotice, setCollegeAddedNotice] = useState<string | null>(null);

  const loadShowcase = useCallback(() => {
    apiRequest<ShowcaseResponse>('/api/public/showcase')
      .then(setShowcase)
      .catch(() => {
        // Keep page clean if showcase request fails momentarily
      });
  }, []);

  useEffect(() => {
    loadShowcase();
  }, [loadShowcase, user?.id, user?.collegeId]);

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setContactSubmitting(true);
    setContactStatus(null);
    try {
      const res = await apiRequest<{ ok: boolean; message: string }>('/api/public/contact', {
        method: 'POST',
        body: JSON.stringify(contactForm),
      });
      setContactStatus({ type: 'success', text: res.message });
      setContactForm({ name: '', email: '', subject: '', message: '' });
    } catch (err) {
      setContactStatus({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to send message right now.',
      });
    } finally {
      setContactSubmitting(false);
    }
  };

  const featuredAlumni = showcase?.featuredAlumni ?? [];
  const stories = featuredAlumni.filter((a) => Boolean(a.successStory));

  return (
    <div className="bg-[#F5DABF] text-[#2B1714]">
      {/* Hero Section */}
      <section className="max-w-7xl mx-auto px-5 sm:px-8 pt-12 pb-16 lg:pt-20 lg:pb-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-sm font-medium text-[#0F3D3A]">
              College-Verified Alumni Mentorship
            </p>
            <h1
              className="mt-4 font-serif font-bold text-[#6C151E] tracking-tight leading-[1.1]"
              style={{ fontSize: 'clamp(2.35rem, 4.4vw, 3.85rem)', textWrap: 'balance' }}
            >
              One College. Many Journeys. Endless Opportunities.
            </h1>
            <p className="mt-6 text-base sm:text-lg leading-relaxed text-[#462A25] max-w-xl">
              Connect with your alumni, gain industry insights and get guidance from
              professionals who started where you are today.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() =>
                  onNavigate(
                    user?.role === 'student'
                      ? 'explore'
                      : user?.role === 'alumni'
                        ? 'appointments'
                        : 'auth',
                  )
                }
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#6C151E] text-[#F5DABF] text-sm font-semibold hover:bg-[#520F16] transition-colors whitespace-nowrap cursor-pointer"
              >
                {user?.role === 'alumni' ? 'Manage Schedule' : 'Explore Alumni'}
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onOpenBecomeMentor}
                className="px-6 py-3 rounded-lg border border-[#0F3D3A] text-[#0F3D3A] text-sm font-semibold hover:bg-[#0F3D3A] hover:text-[#F5DABF] transition-colors whitespace-nowrap cursor-pointer"
              >
                Become a Mentor
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="rounded-2xl overflow-hidden border border-[#D8B693] h-full min-h-[300px] sm:min-h-[380px] bg-[#0F3D3A]">
              <img
                src="/src/assets/images/hero_campus_mentorship_1798610390648.jpg"
                alt="An alumnus mentor walking and conversing with a student in a sunlit university courtyard"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>

        {/* Quiet Quantitative Strip */}
        <div className="mt-14 pt-8 border-t border-[#D7B38F] grid grid-cols-1 sm:grid-cols-3 gap-6">
          <div>
            <p className="font-serif text-3xl font-bold text-[#0F3D3A] tabular-nums">
              {showcase ? showcase.counts.alumniCount : '—'}
            </p>
            <p className="mt-1 text-sm text-[#5C403B]">Alumni mentors sharing guidance</p>
          </div>
          <div>
            <p className="font-serif text-3xl font-bold text-[#0F3D3A] tabular-nums">
              {showcase ? showcase.counts.collegeCount : '—'}
            </p>
            <p className="mt-1 text-sm text-[#5C403B]">Registered partner colleges</p>
          </div>
          <div>
            <p className="font-serif text-3xl font-bold text-[#0F3D3A] tabular-nums">
              {showcase ? showcase.counts.openSlotsCount : '—'}
            </p>
            <p className="mt-1 text-sm text-[#5C403B]">Open 1-on-1 mentorship slots</p>
          </div>
        </div>
      </section>

      {/* About Section */}
      <section id="about" className="bg-[#0F3D3A] text-[#F5DABF] py-20 lg:py-24">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-5">
            <div className="rounded-2xl overflow-hidden border border-[#245A56] bg-[#0A2B29] aspect-[4/3]">
              <img
                src="/src/assets/images/about_library_dialogue_1798610391152.jpg"
                alt="Mentor and student reviewing career notes inside a classic campus library"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>

          <div className="lg:col-span-7">
            <p className="text-sm font-medium text-[#F5DABF]/75">About Alcon Wide</p>
            <h2
              className="mt-3 font-serif font-bold text-[#F5DABF] leading-tight"
              style={{ fontSize: 'clamp(1.9rem, 3.2vw, 2.75rem)', textWrap: 'balance' }}
            >
              A trusted room for graduates and students from the same campus.
            </h2>
            <p className="mt-5 text-base leading-relaxed text-[#F5DABF]/85 max-w-2xl">
              Generic career boards connect strangers. Alcon Wide brings mentorship back to your
              alma mater—verifying college affiliation so every student discovers alumni who sat
              in the same classrooms, tackled the same curriculum, and forged diverse careers
              across engineering, product, science, and design.
            </p>
            <p className="mt-4 text-base leading-relaxed text-[#F5DABF]/85 max-w-2xl">
              Explore full career journey timelines, request one-to-one appointments with smart
              double-booking protection, continue conversations privately through real-time chat,
              and join scheduled video calls inside dedicated private rooms.
            </p>
          </div>
        </div>
      </section>

      {/* How It Works Section */}
      <section className="max-w-7xl mx-auto px-5 sm:px-8 py-20 lg:py-24">
        <div className="max-w-2xl">
          <p className="text-sm font-medium text-[#0F3D3A]">How It Works</p>
          <h2
            className="mt-2 font-serif font-bold text-[#6C151E] leading-tight"
            style={{ fontSize: 'clamp(1.9rem, 3vw, 2.6rem)', textWrap: 'balance' }}
          >
            Four thoughtful steps from first discovery to lasting mentorship.
          </h2>
        </div>

        <div className="mt-12 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
          {[
            {
              num: '01',
              title: 'Join Your College',
              desc: 'Register as a student or alumnus with your college, department, and graduation year.',
            },
            {
              num: '02',
              title: 'Explore Journeys',
              desc: 'Filter alumni by department, batch, company, role, or skills and read their career timeline.',
            },
            {
              num: '03',
              title: 'Book a Slot',
              desc: 'Choose an open time slot. Confirmed bookings automatically block the slot to prevent conflicts.',
            },
            {
              num: '04',
              title: 'Chat & Meet',
              desc: 'Exchange private messages anytime and join your scheduled one-to-one video call together.',
            },
          ].map((step) => (
            <div
              key={step.num}
              className="pt-6 border-t border-[#C99F79] flex flex-col"
            >
              <span className="font-serif text-3xl font-bold text-[#6C151E] tabular-nums">
                {step.num}
              </span>
              <h3 className="mt-4 font-serif text-xl font-semibold text-[#0F3D3A]">
                {step.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#4E332D]">{step.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Featured Alumni Section */}
      <section className="bg-[#FAF0E4] border-y border-[#DFC09F] py-20 lg:py-24">
        <div className="max-w-7xl mx-auto px-5 sm:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-[#0F3D3A]">
                {showcase?.scopedCollegeName
                  ? `Alumni from ${showcase.scopedCollegeName}`
                  : 'Featured Alumni'}
              </p>
              <h2
                className="mt-2 font-serif font-bold text-[#6C151E]"
                style={{ fontSize: 'clamp(1.9rem, 3vw, 2.6rem)' }}
              >
                {showcase?.scopedCollegeName
                  ? 'Mentors from your college ready to guide you.'
                  : 'Mentors ready to share their experience.'}
              </h2>
            </div>
            <button
              type="button"
              onClick={() =>
                onNavigate(
                  user?.role === 'student'
                    ? 'explore'
                    : user?.role === 'alumni'
                      ? 'connections'
                      : 'auth',
                )
              }
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0F3D3A] hover:text-[#6C151E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {user?.role === 'alumni' ? 'View student connections' : 'View full directory'}
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          {featuredAlumni.length === 0 && showcase?.scopedCollegeName ? (
            <div className="mt-12 bg-[#FBF3EA] border border-[#D8B693] rounded-2xl p-10 text-center">
              <p className="font-serif text-xl font-semibold text-[#0F3D3A]">
                No alumni mentors registered yet for {showcase.scopedCollegeName}
              </p>
              <p className="mt-2 text-sm text-[#5C403B]">
                Share this platform with graduates from your college so they can join and connect with students here.
              </p>
            </div>
          ) : (
            <div className="mt-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {featuredAlumni.map((alumnus, idx) => (
              <article
                key={alumnus.userId}
                className="bg-[#FBF3EA] border border-[#D8B693] rounded-2xl p-6 flex flex-col hover:border-[#0F3D3A] transition-colors"
              >
                <Avatar
                  name={alumnus.fullName}
                  src={alumnus.avatarUrl}
                  size="lg"
                  tone={idx % 2 === 0 ? 'green' : 'bordeaux'}
                />
                <h3 className="mt-5 font-serif text-xl font-semibold text-[#2B1714]">
                  {alumnus.fullName}
                </h3>
                <p className="mt-1 text-sm font-medium text-[#0F3D3A]">
                  {alumnus.currentJobRole}
                </p>
                <p className="text-sm text-[#5C403B]">
                  {alumnus.currentCompany}
                </p>
                <p className="mt-3 text-xs text-[#5C403B] tabular-nums">
                  Class of {alumnus.graduationBatch} · {alumnus.yearsExperience} yrs exp
                </p>
                {alumnus.salaryPackage && (
                  <p className="mt-1 text-xs font-medium text-[#6C151E] tabular-nums">
                    Package: {alumnus.salaryPackage}
                  </p>
                )}
                <p className="mt-3 text-xs text-[#5C403B] leading-relaxed">
                  {alumnus.skills.slice(0, 3).join(' · ')}
                </p>
                <div className="mt-auto pt-5">
                  <button
                    type="button"
                    onClick={() => onSelectAlumniFromHome(alumnus.userId)}
                    className="w-full py-2.5 px-4 rounded-lg bg-[#6C151E] text-[#F5DABF] text-sm font-medium hover:bg-[#520F16] transition-colors cursor-pointer"
                  >
                    Connect
                  </button>
                </div>
              </article>
            ))}
          </div>
          )}
        </div>
      </section>

      {/* Success Stories */}
      {stories.length > 0 && (
        <section className="max-w-7xl mx-auto px-5 sm:px-8 py-20 lg:py-24">
          <div className="max-w-2xl">
            <p className="text-sm font-medium text-[#0F3D3A]">Alumni Success Stories</p>
            <h2
              className="mt-2 font-serif font-bold text-[#6C151E]"
              style={{ fontSize: 'clamp(1.9rem, 3vw, 2.6rem)', textWrap: 'balance' }}
            >
              Real conversations that shaped careers.
            </h2>
          </div>

          <div className="mt-12 grid grid-cols-1 md:grid-cols-2 gap-8">
            {stories.slice(0, 4).map((mentor) => (
              <blockquote
                key={mentor.userId}
                className="bg-[#FAF0E4] border border-[#D8B693] rounded-2xl p-8 flex flex-col justify-between"
              >
                <p className="font-serif text-lg leading-relaxed text-[#2B1714]">
                  “{mentor.successStory}”
                </p>
                <footer className="mt-6 pt-5 border-t border-[#E1C2A3] flex items-center gap-3">
                  <Avatar name={mentor.fullName} src={mentor.avatarUrl} size="sm" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#0F3D3A] truncate">
                      Mentored by {mentor.fullName}
                    </p>
                    <p className="text-xs text-[#5C403B] truncate tabular-nums">
                      {mentor.currentJobRole}, {mentor.currentCompany} · Batch of {mentor.graduationBatch}
                    </p>
                  </div>
                </footer>
              </blockquote>
            ))}
          </div>
        </section>
      )}

      {/* Registered Partner Colleges Section */}
      <section className="max-w-7xl mx-auto px-5 sm:px-8 py-16 lg:py-20 border-t border-[#DFC09F]">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="max-w-2xl">
            <p className="text-sm font-medium text-[#0F3D3A]">Partner Campuses</p>
            <h2
              className="mt-2 font-serif font-bold text-[#6C151E]"
              style={{ fontSize: 'clamp(1.75rem, 2.8vw, 2.4rem)', textWrap: 'balance' }}
            >
              Registered Partner Colleges
            </h2>
            <p className="mt-2 text-sm text-[#4E332D]">
              Students and alumni from these institutions can verify their campus affiliation and
              connect inside their own private college network.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setCollegeAddedNotice(null);
              setShowAddCollege(true);
            }}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0F3D3A] text-[#F5DABF] text-sm font-semibold hover:bg-[#0A2B29] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Add College
          </button>
        </div>

        {collegeAddedNotice && (
          <div className="mt-6 flex items-center gap-2 rounded-lg bg-[#0F3D3A]/10 px-4 py-3 text-sm text-[#0F3D3A]">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{collegeAddedNotice}</span>
          </div>
        )}

        <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {(showcase?.colleges ?? []).map((college) => (
            <div
              key={college.id}
              className="bg-[#FAF0E4] border border-[#D8B693] rounded-2xl p-5 flex items-start gap-3.5"
            >
              <div className="h-10 w-10 rounded-xl bg-[#0F3D3A] text-[#F5DABF] flex items-center justify-center shrink-0">
                <Building2 className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h3 className="font-serif text-lg font-semibold text-[#2B1714] leading-snug">
                  {college.name}
                </h3>
                {(college.city || college.domain) && (
                  <p className="mt-1 text-xs text-[#5C403B]">
                    {[college.city, college.domain].filter(Boolean).join(' · ')}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Contact Section */}
      <section id="contact" className="bg-[#FAF0E4] border-t border-[#DFC09F] py-20 lg:py-24">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 grid grid-cols-1 lg:grid-cols-12 gap-12">
          <div className="lg:col-span-5">
            <p className="text-sm font-medium text-[#0F3D3A]">Contact</p>
            <h2
              className="mt-2 font-serif font-bold text-[#6C151E]"
              style={{ fontSize: 'clamp(1.9rem, 3vw, 2.5rem)' }}
            >
              Bring Alcon Wide to your department or graduating class.
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-[#4E332D] max-w-md">
              Questions about alumni verification, college onboarding, or mentorship
              scheduling? Send our team a note and we will reply within one business day.
            </p>
            <div className="mt-8 space-y-3 text-sm text-[#0F3D3A]">
              <p className="flex items-center gap-2.5">
                <Mail className="h-4 w-4 text-[#6C151E]" />
                mentorship@alconwide.edu
              </p>
              <p className="flex items-center gap-2.5">
                <MapPin className="h-4 w-4 text-[#6C151E]" />
                Alumni Relations Office, Main Campus
              </p>
            </div>
          </div>

          <div className="lg:col-span-7">
            <form
              onSubmit={handleContactSubmit}
              className="bg-[#FBF3EA] border border-[#D8B693] rounded-2xl p-6 sm:p-8 space-y-5"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div>
                  <label htmlFor="contact-name" className="block text-sm font-medium text-[#2B1714] mb-1.5">
                    Full Name
                  </label>
                  <input
                    id="contact-name"
                    type="text"
                    required
                    value={contactForm.name}
                    onChange={(e) => setContactForm({ ...contactForm, name: e.target.value })}
                    className="w-full rounded-lg border border-[#CFA985] bg-white/80 px-3.5 py-2.5 text-sm text-[#2B1714] placeholder:text-[#8E7068]"
                    placeholder="Your name"
                  />
                </div>
                <div>
                  <label htmlFor="contact-email" className="block text-sm font-medium text-[#2B1714] mb-1.5">
                    Email Address
                  </label>
                  <input
                    id="contact-email"
                    type="email"
                    required
                    value={contactForm.email}
                    onChange={(e) => setContactForm({ ...contactForm, email: e.target.value })}
                    className="w-full rounded-lg border border-[#CFA985] bg-white/80 px-3.5 py-2.5 text-sm text-[#2B1714] placeholder:text-[#8E7068]"
                    placeholder="you@college.edu"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="contact-subject" className="block text-sm font-medium text-[#2B1714] mb-1.5">
                  Subject
                </label>
                <input
                  id="contact-subject"
                  type="text"
                  required
                  value={contactForm.subject}
                  onChange={(e) => setContactForm({ ...contactForm, subject: e.target.value })}
                  className="w-full rounded-lg border border-[#CFA985] bg-white/80 px-3.5 py-2.5 text-sm text-[#2B1714] placeholder:text-[#8E7068]"
                  placeholder="How can we help?"
                />
              </div>
              <div>
                <label htmlFor="contact-message" className="block text-sm font-medium text-[#2B1714] mb-1.5">
                  Message
                </label>
                <textarea
                  id="contact-message"
                  rows={4}
                  required
                  value={contactForm.message}
                  onChange={(e) => setContactForm({ ...contactForm, message: e.target.value })}
                  className="w-full rounded-lg border border-[#CFA985] bg-white/80 px-3.5 py-2.5 text-sm text-[#2B1714] placeholder:text-[#8E7068]"
                  placeholder="Share your message..."
                />
              </div>

              {contactStatus && (
                <div
                  className={`flex items-center gap-2 text-sm rounded-lg px-4 py-3 ${
                    contactStatus.type === 'success'
                      ? 'bg-[#0F3D3A]/10 text-[#0F3D3A]'
                      : 'bg-[#6C151E]/10 text-[#6C151E]'
                  }`}
                >
                  {contactStatus.type === 'success' && <CheckCircle2 className="h-4 w-4 shrink-0" />}
                  <span>{contactStatus.text}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={contactSubmitting}
                className="px-6 py-3 rounded-lg bg-[#6C151E] text-[#F5DABF] text-sm font-semibold hover:bg-[#520F16] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {contactSubmitting ? 'Sending...' : 'Send Message'}
              </button>
            </form>
          </div>
        </div>
      </section>

      {showAddCollege && (
        <AddCollegeModal
          onClose={() => setShowAddCollege(false)}
          onAdded={(created) => {
            setShowAddCollege(false);
            setCollegeAddedNotice(
              `${created.name} is now registered as a partner college. Students and alumni can select it during signup.`,
            );
            loadShowcase();
          }}
        />
      )}
    </div>
  );
}
