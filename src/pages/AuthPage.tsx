import React, { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { apiRequest } from '../lib/api.ts';
import { signInWithGoogle } from '../lib/firebase.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { AddCollegeModal } from '../components/AddCollegeModal.tsx';
import type { AuthUser, CollegeOption, UserRole } from '../types.ts';

interface AuthPageProps {
  initialMode?: 'login' | 'signup';
  initialRole?: UserRole;
  onAuthenticated: (user: AuthUser) => void;
}

export function AuthPage({
  initialMode = 'login',
  initialRole = 'student',
  onAuthenticated,
}: AuthPageProps) {
  const { setSession } = useAuth();
  const [mode, setMode] = useState<'login' | 'signup'>(initialMode);
  const [colleges, setColleges] = useState<CollegeOption[]>([]);
  const [collegesError, setCollegesError] = useState<string | null>(null);
  const [collegesLoading, setCollegesLoading] = useState(true);
  const [useCustomCollege, setUseCustomCollege] = useState(false);
  const [showAddCollege, setShowAddCollege] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Google onboarding state when a Google account signs in for the first time
  const [googlePendingToken, setGooglePendingToken] = useState<string | null>(null);
  const [googleProfile, setGoogleProfile] = useState<{
    email: string;
    fullName: string;
  } | null>(null);

  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  const [signupForm, setSignupForm] = useState({
    fullName: '',
    email: '',
    password: '',
    collegeName: 'Alcon Institute of Technology',
    department: 'Computer Science',
    graduationYear: initialRole === 'alumni' ? 2018 : 2026,
    role: initialRole as UserRole,
  });

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    setSignupForm((prev) => ({
      ...prev,
      role: initialRole,
      graduationYear: initialRole === 'alumni' ? 2018 : 2026,
    }));
  }, [initialRole]);

  const loadColleges = async (retriesLeft = 1) => {
    setCollegesLoading(true);
    setCollegesError(null);
    let retrying = false;
    try {
      const res = await apiRequest<{ colleges: CollegeOption[] }>('/api/public/showcase');
      const list = Array.isArray(res.colleges) ? res.colleges : [];
      setColleges(list);
      setSignupForm((prev) => {
        if (list.length > 0 && !list.some((c) => c.name === prev.collegeName)) {
          return { ...prev, collegeName: list[0].name };
        }
        return prev;
      });
    } catch (err) {
      if (retriesLeft > 0) {
        retrying = true;
        setTimeout(() => {
          loadColleges(retriesLeft - 1);
        }, 1200);
        return;
      }
      setCollegesError(
        err instanceof Error ? err.message : 'Could not load the college list right now.',
      );
    } finally {
      if (!retrying) {
        setCollegesLoading(false);
      }
    }
  };

  useEffect(() => {
    loadColleges(1);
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const data = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      setSession(data.token, data.user);
      onAuthenticated(data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const data = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(signupForm),
      });
      setSession(data.token, data.user);
      onAuthenticated(data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create account.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleAuth = async () => {
    setError('');
    setSubmitting(true);
    try {
      const cred = await signInWithGoogle();
      const idToken = await cred.user.getIdToken();
      const res = await apiRequest<{
        needsOnboarding: boolean;
        token?: string;
        user?: AuthUser;
        profile?: { email: string; fullName: string };
      }>('/api/auth/google-session', { method: 'POST' }, idToken);

      if (res.needsOnboarding && res.profile) {
        setGooglePendingToken(idToken);
        setGoogleProfile(res.profile);
        setSignupForm((prev) => ({
          ...prev,
          fullName: res.profile?.fullName || prev.fullName,
          email: res.profile?.email || prev.email,
        }));
      } else if (res.token && res.user) {
        setSession(res.token, res.user);
        onAuthenticated(res.user);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in was cancelled or failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleOnboard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!googlePendingToken) return;
    setError('');
    setSubmitting(true);
    try {
      const data = await apiRequest<{ token: string; user: AuthUser }>(
        '/api/auth/google-onboard',
        {
          method: 'POST',
          body: JSON.stringify({
            fullName: signupForm.fullName,
            collegeName: signupForm.collegeName,
            department: signupForm.department,
            graduationYear: signupForm.graduationYear,
            role: signupForm.role,
          }),
        },
        googlePendingToken,
      );
      setSession(data.token, data.user);
      onAuthenticated(data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to finish profile setup.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="max-w-6xl mx-auto px-5 sm:px-8 py-12 lg:py-20">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        {/* Left context panel */}
        <div className="lg:col-span-5 bg-[#0F3D3A] text-[#F5DABF] rounded-2xl p-8 sm:p-10">
          <p className="text-sm font-medium text-[#F5DABF]/75">Member Access</p>
          <h1 className="mt-3 font-serif text-3xl sm:text-4xl font-bold leading-tight">
            Your campus network, verified and private.
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-[#F5DABF]/85">
            Students connect exclusively with alumni from their registered college.
            Alumni control their biography, career journey timeline, salary visibility,
            and mentorship calendar.
          </p>
          <div className="mt-8 pt-6 border-t border-[#1F5652] space-y-3 text-sm text-[#F5DABF]/90">
            <p>Partner colleges currently listed:</p>
            {collegesLoading && colleges.length === 0 ? (
              <p className="text-xs text-[#F5DABF]/65">Loading partner colleges…</p>
            ) : collegesError && colleges.length === 0 ? (
              <div className="space-y-2">
                <p className="text-xs text-[#F5DABF]/75">{collegesError}</p>
                <button
                  type="button"
                  onClick={() => loadColleges(0)}
                  className="text-xs font-semibold underline text-[#F5DABF] hover:text-white cursor-pointer"
                >
                  Retry loading colleges
                </button>
              </div>
            ) : (
              <ul className="space-y-1.5 text-xs text-[#F5DABF]/80">
                {colleges.map((c) => (
                  <li key={c.id}>
                    {c.name}
                    {c.city ? ` · ${c.city}` : ''}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Right auth card */}
        <div className="lg:col-span-7 bg-[#FBF3EA] border border-[#D8B693] rounded-2xl p-6 sm:p-10">
          {googlePendingToken && googleProfile ? (
            <form onSubmit={handleGoogleOnboard} className="space-y-5">
              <div>
                <h2 className="font-serif text-2xl font-bold text-[#6C151E]">
                  Complete Your College Profile
                </h2>
                <p className="mt-1 text-sm text-[#5C403B]">
                  Signed in as {googleProfile.email}. Confirm your campus details to continue.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2 p-1 bg-[#EED3B7] rounded-lg">
                {(['student', 'alumni'] as UserRole[]).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setSignupForm({ ...signupForm, role: r })}
                    className={`py-2 text-sm font-medium rounded-md transition-colors cursor-pointer ${
                      signupForm.role === r
                        ? 'bg-[#0F3D3A] text-[#F5DABF]'
                        : 'text-[#2B1714] hover:bg-[#E7C6A4]'
                    }`}
                  >
                    {r === 'student' ? 'Student' : 'Alumni Mentor'}
                  </button>
                ))}
              </div>

              <div>
                <label className="block text-sm font-medium text-[#2B1714] mb-1.5">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={signupForm.fullName}
                  onChange={(e) => setSignupForm({ ...signupForm, fullName: e.target.value })}
                  className="w-full rounded-lg border border-[#CFA985] bg-white/80 px-3.5 py-2.5 text-sm"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-sm font-medium text-[#2B1714]">
                    College Name
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowAddCollege(true)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#6C151E] hover:underline cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add College
                  </button>
                </div>
                {!useCustomCollege && colleges.length > 0 ? (
                  <select
                    required
                    value={signupForm.collegeName}
                    onChange={(e) => {
                      if (e.target.value === '__other__') {
                        setUseCustomCollege(true);
                        setSignupForm({ ...signupForm, collegeName: '' });
                      } else {
                        setSignupForm({ ...signupForm, collegeName: e.target.value });
                      }
                    }}
                    className="w-full rounded-lg border border-[#CFA985] bg-white/80 px-3.5 py-2.5 text-sm"
                  >
                    {colleges.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name}
                        {c.city ? ` (${c.city})` : ''}
                      </option>
                    ))}
                    <option value="__other__">+ Register a different college</option>
                  </select>
                ) : (
                  <div className="space-y-2">
                    <input
                      type="text"
                      required
                      placeholder="Enter your official college name"
                      value={signupForm.collegeName}
                      onChange={(e) => setSignupForm({ ...signupForm, collegeName: e.target.value })}
                      className="w-full rounded-lg border border-[#CFA985] bg-white/80 px-3.5 py-2.5 text-sm"
                    />
                    {colleges.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setUseCustomCollege(false);
                          setSignupForm({ ...signupForm, collegeName: colleges[0].name });
                        }}
                        className="text-xs font-medium text-[#0F3D3A] hover:underline cursor-pointer"
                      >
                        Choose from registered colleges
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-[#2B1714] mb-1.5">
                    Department
                  </label>
                  <input
                    type="text"
                    required
                    value={signupForm.department}
                    onChange={(e) => setSignupForm({ ...signupForm, department: e.target.value })}
                    className="w-full rounded-lg border border-[#CFA985] bg-white/80 px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#2B1714] mb-1.5">
                    Graduation Year
                  </label>
                  <input
                    type="number"
                    required
                    min={1960}
                    max={2035}
                    value={signupForm.graduationYear}
                    onChange={(e) =>
                      setSignupForm({ ...signupForm, graduationYear: Number(e.target.value) })
                    }
                    className="w-full rounded-lg border border-[#CFA985] bg-white/80 px-3.5 py-2.5 text-sm tabular-nums"
                  />
                </div>
              </div>

              {error && (
                <p className="text-sm text-[#6C151E] bg-[#6C151E]/10 px-4 py-2.5 rounded-lg">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 rounded-lg bg-[#6C151E] text-[#F5DABF] text-sm font-semibold hover:bg-[#520F16] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {submitting ? 'Saving profile...' : 'Continue to Alcon Wide'}
              </button>
            </form>
          ) : (
            <div>
              {/* Mode Switch */}
              <div className="grid grid-cols-2 gap-2 p-1 bg-[#EED3B7] rounded-lg mb-7">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError('');
                  }}
                  className={`py-2 text-sm font-semibold rounded-md transition-colors cursor-pointer ${
                    mode === 'login'
                      ? 'bg-[#6C151E] text-[#F5DABF]'
                      : 'text-[#2B1714] hover:bg-[#E7C6A4]'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('signup');
                    setError('');
                  }}
                  className={`py-2 text-sm font-semibold rounded-md transition-colors cursor-pointer ${
                    mode === 'signup'
                      ? 'bg-[#6C151E] text-[#F5DABF]'
                      : 'text-[#2B1714] hover:bg-[#E7C6A4]'
                  }`}
                >
                  Create Account
                </button>
              </div>

              {/* Google Sign-In */}
              <button
                type="button"
                disabled={submitting}
                onClick={handleGoogleAuth}
                className="w-full py-2.5 px-4 rounded-lg border border-[#0F3D3A] text-[#0F3D3A] text-sm font-semibold hover:bg-[#0F3D3A] hover:text-[#F5DABF] transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Continue with Google</span>
              </button>

              <div className="my-6 flex items-center gap-3 text-xs text-[#705049]">
                <span className="h-px flex-1 bg-[#DFC09F]" />
                <span>or use your email</span>
                <span className="h-px flex-1 bg-[#DFC09F]" />
              </div>

              {mode === 'login' ? (
                <form onSubmit={handleLogin} className="space-y-4">
                  <div>
                    <label htmlFor="login-email" className="block text-sm font-medium text-[#2B1714] mb-1.5">
                      Email Address
                    </label>
                    <input
                      id="login-email"
                      type="email"
                      required
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      className="w-full rounded-lg border border-[#CFA985] bg-white/80 px-3.5 py-2.5 text-sm"
                      placeholder="you@alcon.edu"
                    />
                  </div>
                  <div>
                    <label htmlFor="login-password" className="block text-sm font-medium text-[#2B1714] mb-1.5">
                      Password
                    </label>
                    <input
                      id="login-password"
                      type="password"
                      required
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      className="w-full rounded-lg border border-[#CFA985] bg-white/80 px-3.5 py-2.5 text-sm"
                      placeholder="Enter your password"
                    />
                  </div>

                  {error && (
                    <p className="text-sm text-[#6C151E] bg-[#6C151E]/10 px-4 py-2.5 rounded-lg">
                      {error}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-3 rounded-lg bg-[#6C151E] text-[#F5DABF] text-sm font-semibold hover:bg-[#520F16] disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    {submitting ? 'Signing in...' : 'Sign In'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleSignup} className="space-y-4">
                  <div>
                    <span className="block text-sm font-medium text-[#2B1714] mb-1.5">
                      Account Type
                    </span>
                    <div className="grid grid-cols-2 gap-2 p-1 bg-[#EED3B7] rounded-lg">
                      {(['student', 'alumni'] as UserRole[]).map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() =>
                            setSignupForm({
                              ...signupForm,
                              role: r,
                              graduationYear: r === 'alumni' ? 2018 : 2026,
                            })
                          }
                          className={`py-2 text-sm font-medium rounded-md transition-colors cursor-pointer ${
                            signupForm.role === r
                              ? 'bg-[#0F3D3A] text-[#F5DABF]'
                              : 'text-[#2B1714] hover:bg-[#E7C6A4]'
                          }`}
                        >
                          {r === 'student' ? 'Student' : 'Alumni'}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="su-name" className="block text-sm font-medium text-[#2B1714] mb-1.5">
                        Full Name
                      </label>
                      <input
                        id="su-name"
                        type="text"
                        required
                        value={signupForm.fullName}
                        onChange={(e) => setSignupForm({ ...signupForm, fullName: e.target.value })}
                        className="w-full rounded-lg border border-[#CFA985] bg-white/80 px-3.5 py-2.5 text-sm"
                        placeholder="Aarav Sharma"
                      />
                    </div>
                    <div>
                      <label htmlFor="su-email" className="block text-sm font-medium text-[#2B1714] mb-1.5">
                        Email Address
                      </label>
                      <input
                        id="su-email"
                        type="email"
                        required
                        value={signupForm.email}
                        onChange={(e) => setSignupForm({ ...signupForm, email: e.target.value })}
                        className="w-full rounded-lg border border-[#CFA985] bg-white/80 px-3.5 py-2.5 text-sm"
                        placeholder="aarav@alcon.edu"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="su-password" className="block text-sm font-medium text-[#2B1714] mb-1.5">
                      Password
                    </label>
                    <input
                      id="su-password"
                      type="password"
                      required
                      minLength={8}
                      value={signupForm.password}
                      onChange={(e) => setSignupForm({ ...signupForm, password: e.target.value })}
                      className="w-full rounded-lg border border-[#CFA985] bg-white/80 px-3.5 py-2.5 text-sm"
                      placeholder="At least 8 characters"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="su-college" className="block text-sm font-medium text-[#2B1714]">
                        College Name
                      </label>
                      <button
                        type="button"
                        onClick={() => setShowAddCollege(true)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#6C151E] hover:underline cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add College
                      </button>
                    </div>
                    {!useCustomCollege && colleges.length > 0 ? (
                      <select
                        id="su-college"
                        required
                        value={signupForm.collegeName}
                        onChange={(e) => {
                          if (e.target.value === '__other__') {
                            setUseCustomCollege(true);
                            setSignupForm({ ...signupForm, collegeName: '' });
                          } else {
                            setSignupForm({ ...signupForm, collegeName: e.target.value });
                          }
                        }}
                        className="w-full rounded-lg border border-[#CFA985] bg-white/80 px-3.5 py-2.5 text-sm"
                      >
                        {colleges.map((c) => (
                          <option key={c.id} value={c.name}>
                            {c.name}
                            {c.city ? ` (${c.city})` : ''}
                          </option>
                        ))}
                        <option value="__other__">+ Register a different college</option>
                      </select>
                    ) : (
                      <div className="space-y-2">
                        <input
                          id="su-college"
                          type="text"
                          required
                          placeholder="Enter your official college name"
                          value={signupForm.collegeName}
                          onChange={(e) =>
                            setSignupForm({ ...signupForm, collegeName: e.target.value })
                          }
                          className="w-full rounded-lg border border-[#CFA985] bg-white/80 px-3.5 py-2.5 text-sm"
                        />
                        {colleges.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setUseCustomCollege(false);
                              setSignupForm({ ...signupForm, collegeName: colleges[0].name });
                            }}
                            className="text-xs font-medium text-[#0F3D3A] hover:underline cursor-pointer"
                          >
                            Choose from registered colleges
                          </button>
                        )}
                      </div>
                    )}
                    <p className="mt-1 text-xs text-[#5C403B]">
                      You will strictly see alumni and connections from this college.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="su-dept" className="block text-sm font-medium text-[#2B1714] mb-1.5">
                        Department
                      </label>
                      <input
                        id="su-dept"
                        type="text"
                        required
                        value={signupForm.department}
                        onChange={(e) => setSignupForm({ ...signupForm, department: e.target.value })}
                        className="w-full rounded-lg border border-[#CFA985] bg-white/80 px-3.5 py-2.5 text-sm"
                      />
                    </div>
                    <div>
                      <label htmlFor="su-year" className="block text-sm font-medium text-[#2B1714] mb-1.5">
                        Graduation Year
                      </label>
                      <input
                        id="su-year"
                        type="number"
                        required
                        min={1960}
                        max={2035}
                        value={signupForm.graduationYear}
                        onChange={(e) =>
                          setSignupForm({ ...signupForm, graduationYear: Number(e.target.value) })
                        }
                        className="w-full rounded-lg border border-[#CFA985] bg-white/80 px-3.5 py-2.5 text-sm tabular-nums"
                      />
                    </div>
                  </div>

                  {error && (
                    <p className="text-sm text-[#6C151E] bg-[#6C151E]/10 px-4 py-2.5 rounded-lg">
                      {error}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-3 rounded-lg bg-[#6C151E] text-[#F5DABF] text-sm font-semibold hover:bg-[#520F16] disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    {submitting ? 'Creating account...' : 'Create Account'}
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>

      {showAddCollege && (
        <AddCollegeModal
          onClose={() => setShowAddCollege(false)}
          onAdded={(created) => {
            setShowAddCollege(false);
            setUseCustomCollege(false);
            setColleges((prev) =>
              prev.some((c) => c.id === created.id) ? prev : [...prev, created],
            );
            setSignupForm((prev) => ({ ...prev, collegeName: created.name }));
          }}
        />
      )}
    </section>
  );
}
