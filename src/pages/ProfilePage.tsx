import React, { useEffect, useState } from 'react';
import { CheckCircle2, Plus, Trash2 } from 'lucide-react';
import { apiRequest } from '../lib/api.ts';
import { useAuth } from '../context/AuthContext.tsx';
import type { AuthUser, CareerMilestone } from '../types.ts';
import { Avatar } from '../components/Avatar.tsx';
import { CareerTimeline } from '../components/CareerTimeline.tsx';

interface ProfilePageProps {
  user: AuthUser;
}

export function ProfilePage({ user }: ProfilePageProps) {
  const { refreshMe } = useAuth();
  const isAlumni = user.role === 'alumni';

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );

  // Alumni fields
  const [alumniForm, setAlumniForm] = useState({
    fullName: user.fullName,
    department: user.department,
    graduationBatch: user.graduationYear,
    currentCompany: '',
    currentJobRole: '',
    yearsExperience: 0,
    salaryPackage: '',
    shareSalary: false,
    bio: '',
    linkedinUrl: '',
    avatarUrl: user.avatarUrl || '',
    skillsText: '',
  });
  const [milestones, setMilestones] = useState<CareerMilestone[]>([]);

  // Student fields
  const [studentForm, setStudentForm] = useState({
    fullName: user.fullName,
    department: user.department,
    graduationYear: user.graduationYear,
    bio: '',
    careerInterests: '',
    linkedinUrl: '',
    avatarUrl: user.avatarUrl || '',
  });

  useEffect(() => {
    setLoading(true);
    apiRequest<{
      user: AuthUser;
      alumniProfile?: {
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
        skills: string[];
        milestones: CareerMilestone[];
      } | null;
      studentProfile?: {
        department: string;
        graduationYear: number;
        bio: string;
        careerInterests: string;
        linkedinUrl: string | null;
        avatarUrl: string | null;
      } | null;
    }>('/api/profile/me')
      .then((res) => {
        if (isAlumni && res.alumniProfile) {
          const p = res.alumniProfile;
          setAlumniForm({
            fullName: res.user.fullName,
            department: p.department,
            graduationBatch: p.graduationBatch,
            currentCompany: p.currentCompany,
            currentJobRole: p.currentJobRole,
            yearsExperience: p.yearsExperience,
            salaryPackage: p.salaryPackage || '',
            shareSalary: p.shareSalary,
            bio: p.bio,
            linkedinUrl: p.linkedinUrl || '',
            avatarUrl: p.avatarUrl || '',
            skillsText: (p.skills || []).join(', '),
          });
          setMilestones(p.milestones || []);
        } else if (!isAlumni && res.studentProfile) {
          const s = res.studentProfile;
          setStudentForm({
            fullName: res.user.fullName,
            department: s.department,
            graduationYear: s.graduationYear,
            bio: s.bio,
            careerInterests: s.careerInterests,
            linkedinUrl: s.linkedinUrl || '',
            avatarUrl: s.avatarUrl || '',
          });
        }
      })
      .finally(() => setLoading(false));
  }, [isAlumni]);

  const handleSaveAlumni = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const skills = alumniForm.skillsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      await apiRequest('/api/profile/alumni', {
        method: 'PUT',
        body: JSON.stringify({
          fullName: alumniForm.fullName,
          department: alumniForm.department,
          graduationBatch: Number(alumniForm.graduationBatch),
          currentCompany: alumniForm.currentCompany,
          currentJobRole: alumniForm.currentJobRole,
          yearsExperience: Number(alumniForm.yearsExperience),
          salaryPackage: alumniForm.salaryPackage.trim() || null,
          shareSalary: alumniForm.shareSalary,
          bio: alumniForm.bio,
          linkedinUrl: alumniForm.linkedinUrl.trim() || null,
          avatarUrl: alumniForm.avatarUrl.trim() || null,
          skills,
          milestones: milestones.filter(
            (m) => m.year.trim() && m.title.trim() && m.organization.trim(),
          ),
        }),
      });
      await refreshMe();
      setFeedback({ type: 'success', text: 'Your mentor profile has been updated.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to save profile.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      await apiRequest('/api/profile/student', {
        method: 'PUT',
        body: JSON.stringify({
          fullName: studentForm.fullName,
          department: studentForm.department,
          graduationYear: Number(studentForm.graduationYear),
          bio: studentForm.bio,
          careerInterests: studentForm.careerInterests,
          linkedinUrl: studentForm.linkedinUrl.trim() || null,
          avatarUrl: studentForm.avatarUrl.trim() || null,
        }),
      });
      await refreshMe();
      setFeedback({ type: 'success', text: 'Your student profile has been updated.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to save profile.',
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <section className="max-w-5xl mx-auto px-5 sm:px-8 py-12">
        <p className="text-sm text-[#5C403B]">Loading your profile...</p>
      </section>
    );
  }

  return (
    <section className="max-w-5xl mx-auto px-5 sm:px-8 py-12">
      <div className="flex items-center gap-5">
        <Avatar
          name={isAlumni ? alumniForm.fullName : studentForm.fullName}
          src={isAlumni ? alumniForm.avatarUrl : studentForm.avatarUrl}
          size="xl"
        />
        <div>
          <p className="text-sm font-medium text-[#0F3D3A]">
            {user.collegeName} · {isAlumni ? 'Alumni Mentor' : 'Student'}
          </p>
          <h1 className="mt-1 font-serif text-3xl sm:text-4xl font-bold text-[#6C151E]">
            Profile Management
          </h1>
          <p className="mt-1 text-xs text-[#5C403B]">
            {user.email}
            {user.collegeEmailVerified ? ' · Verified campus domain' : ''}
          </p>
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

      {isAlumni ? (
        <form onSubmit={handleSaveAlumni} className="mt-8 space-y-8">
          <div className="bg-[#FBF3EA] border border-[#D8B693] rounded-2xl p-6 sm:p-8 space-y-5">
            <h2 className="font-serif text-2xl font-semibold text-[#0F3D3A]">
              Professional Details
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <label className="block text-sm font-medium text-[#2B1714] mb-1.5">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={alumniForm.fullName}
                  onChange={(e) => setAlumniForm({ ...alumniForm, fullName: e.target.value })}
                  className="w-full rounded-lg border border-[#CFA985] bg-white/85 px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-[#2B1714] mb-1.5">
                  Department
                </label>
                <input
                  type="text"
                  required
                  value={alumniForm.department}
                  onChange={(e) => setAlumniForm({ ...alumniForm, department: e.target.value })}
                  className="w-full rounded-lg border border-[#CFA985] bg-white/85 px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-[#2B1714] mb-1.5">
                  Current Company
                </label>
                <input
                  type="text"
                  required
                  value={alumniForm.currentCompany}
                  onChange={(e) =>
                    setAlumniForm({ ...alumniForm, currentCompany: e.target.value })
                  }
                  className="w-full rounded-lg border border-[#CFA985] bg-white/85 px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-[#2B1714] mb-1.5">
                  Current Job Role
                </label>
                <input
                  type="text"
                  required
                  value={alumniForm.currentJobRole}
                  onChange={(e) =>
                    setAlumniForm({ ...alumniForm, currentJobRole: e.target.value })
                  }
                  className="w-full rounded-lg border border-[#CFA985] bg-white/85 px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-[#2B1714] mb-1.5">
                  Graduation Batch
                </label>
                <input
                  type="number"
                  required
                  min={1960}
                  max={2035}
                  value={alumniForm.graduationBatch}
                  onChange={(e) =>
                    setAlumniForm({ ...alumniForm, graduationBatch: Number(e.target.value) })
                  }
                  className="w-full rounded-lg border border-[#CFA985] bg-white/85 px-3.5 py-2.5 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-[#2B1714] mb-1.5">
                  Years of Experience
                </label>
                <input
                  type="number"
                  required
                  min={0}
                  max={60}
                  value={alumniForm.yearsExperience}
                  onChange={(e) =>
                    setAlumniForm({ ...alumniForm, yearsExperience: Number(e.target.value) })
                  }
                  className="w-full rounded-lg border border-[#CFA985] bg-white/85 px-3.5 py-2.5 text-sm tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-[#2B1714] mb-1.5">
                Skills and Expertise (comma separated)
              </label>
              <input
                type="text"
                value={alumniForm.skillsText}
                onChange={(e) => setAlumniForm({ ...alumniForm, skillsText: e.target.value })}
                placeholder="System Design, Product Strategy, Resume Review"
                className="w-full rounded-lg border border-[#CFA985] bg-white/85 px-3.5 py-2.5 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <label className="block text-sm font-medium text-[#2B1714] mb-1.5">
                  LinkedIn Profile URL
                </label>
                <input
                  type="url"
                  value={alumniForm.linkedinUrl}
                  onChange={(e) => setAlumniForm({ ...alumniForm, linkedinUrl: e.target.value })}
                  placeholder="https://linkedin.com/in/yourname"
                  className="w-full rounded-lg border border-[#CFA985] bg-white/85 px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-[#2B1714] mb-1.5">
                  Profile Photo URL (optional)
                </label>
                <input
                  type="url"
                  value={alumniForm.avatarUrl}
                  onChange={(e) => setAlumniForm({ ...alumniForm, avatarUrl: e.target.value })}
                  placeholder="https://..."
                  className="w-full rounded-lg border border-[#CFA985] bg-white/85 px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 items-end">
              <div>
                <label className="block text-sm font-medium text-[#2B1714] mb-1.5">
                  Salary Package (optional)
                </label>
                <input
                  type="text"
                  value={alumniForm.salaryPackage}
                  onChange={(e) =>
                    setAlumniForm({ ...alumniForm, salaryPackage: e.target.value })
                  }
                  placeholder="e.g., $160,000 / yr or 24 LPA"
                  className="w-full rounded-lg border border-[#CFA985] bg-white/85 px-3.5 py-2.5 text-sm"
                />
              </div>
              <label className="flex items-center gap-2.5 text-sm text-[#2B1714] pb-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={alumniForm.shareSalary}
                  onChange={(e) =>
                    setAlumniForm({ ...alumniForm, shareSalary: e.target.checked })
                  }
                  className="h-4 w-4 accent-[#6C151E]"
                />
                <span>I consent to share my salary package with students from my college</span>
              </label>
            </div>

            <div>
              <label className="block text-sm font-medium text-[#2B1714] mb-1.5">
                Professional Biography
              </label>
              <textarea
                rows={4}
                value={alumniForm.bio}
                onChange={(e) => setAlumniForm({ ...alumniForm, bio: e.target.value })}
                placeholder="Tell students about your work and how you can help..."
                className="w-full rounded-lg border border-[#CFA985] bg-white/85 px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>

          {/* Career Journey Editor */}
          <div className="bg-[#FAF0E4] border border-[#D8B693] rounded-2xl p-6 sm:p-8 space-y-6">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="font-serif text-2xl font-semibold text-[#0F3D3A]">
                  Career Journey Timeline
                </h2>
                <p className="text-xs text-[#5C403B] mt-1">
                  Highlight your path from graduation to your current role.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setMilestones([
                    ...milestones,
                    { year: String(new Date().getFullYear()), title: '', organization: '', description: '' },
                  ])
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#0F3D3A] text-[#0F3D3A] text-xs font-semibold hover:bg-[#0F3D3A] hover:text-[#F5DABF] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Milestone
              </button>
            </div>

            <div className="space-y-4">
              {milestones.map((m, idx) => (
                <div
                  key={idx}
                  className="bg-[#FBF3EA] border border-[#DFC09F] rounded-xl p-4 space-y-3"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                    <input
                      type="text"
                      placeholder="Year"
                      value={m.year}
                      onChange={(e) => {
                        const next = [...milestones];
                        next[idx] = { ...next[idx], year: e.target.value };
                        setMilestones(next);
                      }}
                      className="sm:col-span-2 rounded-lg border border-[#CFA985] bg-white/90 px-3 py-2 text-sm tabular-nums"
                    />
                    <input
                      type="text"
                      placeholder="Role / Degree"
                      value={m.title}
                      onChange={(e) => {
                        const next = [...milestones];
                        next[idx] = { ...next[idx], title: e.target.value };
                        setMilestones(next);
                      }}
                      className="sm:col-span-5 rounded-lg border border-[#CFA985] bg-white/90 px-3 py-2 text-sm"
                    />
                    <input
                      type="text"
                      placeholder="Company / College"
                      value={m.organization}
                      onChange={(e) => {
                        const next = [...milestones];
                        next[idx] = { ...next[idx], organization: e.target.value };
                        setMilestones(next);
                      }}
                      className="sm:col-span-4 rounded-lg border border-[#CFA985] bg-white/90 px-3 py-2 text-sm"
                    />
                    <button
                      type="button"
                      aria-label="Remove milestone"
                      onClick={() => setMilestones(milestones.filter((_, i) => i !== idx))}
                      className="sm:col-span-1 flex items-center justify-center rounded-lg text-[#6C151E] hover:bg-[#6C151E]/10 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <input
                    type="text"
                    placeholder="Short note about this milestone (optional)"
                    value={m.description}
                    onChange={(e) => {
                      const next = [...milestones];
                      next[idx] = { ...next[idx], description: e.target.value };
                      setMilestones(next);
                    }}
                    className="w-full rounded-lg border border-[#CFA985] bg-white/90 px-3 py-2 text-sm"
                  />
                </div>
              ))}
            </div>

            {milestones.length > 0 && (
              <div className="pt-4 border-t border-[#DFC09F]">
                <p className="text-xs font-medium text-[#5C403B] mb-4">Timeline Preview</p>
                <CareerTimeline milestones={milestones} />
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={saving}
            className="px-7 py-3 rounded-lg bg-[#6C151E] text-[#F5DABF] text-sm font-semibold hover:bg-[#520F16] disabled:opacity-60 transition-colors cursor-pointer"
          >
            {saving ? 'Saving changes...' : 'Save Mentor Profile'}
          </button>
        </form>
      ) : (
        <form
          onSubmit={handleSaveStudent}
          className="mt-8 bg-[#FBF3EA] border border-[#D8B693] rounded-2xl p-6 sm:p-8 space-y-5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <label className="block text-sm font-medium text-[#2B1714] mb-1.5">Full Name</label>
              <input
                type="text"
                required
                value={studentForm.fullName}
                onChange={(e) => setStudentForm({ ...studentForm, fullName: e.target.value })}
                className="w-full rounded-lg border border-[#CFA985] bg-white/85 px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#2B1714] mb-1.5">Department</label>
              <input
                type="text"
                required
                value={studentForm.department}
                onChange={(e) => setStudentForm({ ...studentForm, department: e.target.value })}
                className="w-full rounded-lg border border-[#CFA985] bg-white/85 px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#2B1714] mb-1.5">
                Graduation Year
              </label>
              <input
                type="number"
                required
                min={2020}
                max={2035}
                value={studentForm.graduationYear}
                onChange={(e) =>
                  setStudentForm({ ...studentForm, graduationYear: Number(e.target.value) })
                }
                className="w-full rounded-lg border border-[#CFA985] bg-white/85 px-3.5 py-2.5 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#2B1714] mb-1.5">
                LinkedIn Profile (optional)
              </label>
              <input
                type="url"
                value={studentForm.linkedinUrl}
                onChange={(e) => setStudentForm({ ...studentForm, linkedinUrl: e.target.value })}
                className="w-full rounded-lg border border-[#CFA985] bg-white/85 px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-[#2B1714] mb-1.5">
              Career Interests
            </label>
            <input
              type="text"
              value={studentForm.careerInterests}
              onChange={(e) =>
                setStudentForm({ ...studentForm, careerInterests: e.target.value })
              }
              placeholder="Backend Engineering, Product Management, Research"
              className="w-full rounded-lg border border-[#CFA985] bg-white/85 px-3.5 py-2.5 text-sm"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-[#2B1714] mb-1.5">Short Bio</label>
            <textarea
              rows={4}
              value={studentForm.bio}
              onChange={(e) => setStudentForm({ ...studentForm, bio: e.target.value })}
              placeholder="Share what you are studying and the guidance you are looking for..."
              className="w-full rounded-lg border border-[#CFA985] bg-white/85 px-3.5 py-2.5 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="px-7 py-3 rounded-lg bg-[#6C151E] text-[#F5DABF] text-sm font-semibold hover:bg-[#520F16] disabled:opacity-60 transition-colors cursor-pointer"
          >
            {saving ? 'Saving...' : 'Save Student Profile'}
          </button>
        </form>
      )}
    </section>
  );
}
