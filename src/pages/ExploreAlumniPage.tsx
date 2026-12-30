import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { apiRequest } from '../lib/api.ts';
import type { AlumnusSummary, AuthUser } from '../types.ts';
import { Avatar } from '../components/Avatar.tsx';
import { AlumniDetailModal } from './AlumniDetailModal.tsx';

interface ExploreAlumniPageProps {
  user: AuthUser;
  initialAlumnusId?: number | null;
  onClearInitialAlumnus: () => void;
  onStartChat: (targetUserId: number) => void;
}

interface Facets {
  departments: string[];
  batches: string[];
  companies: string[];
  roles: string[];
  skills: string[];
}

export function ExploreAlumniPage({
  user,
  initialAlumnusId,
  onClearInitialAlumnus,
  onStartChat,
}: ExploreAlumniPageProps) {
  const [alumni, setAlumni] = useState<AlumnusSummary[]>([]);
  const [facets, setFacets] = useState<Facets>({
    departments: [],
    batches: [],
    companies: [],
    roles: [],
    skills: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [department, setDepartment] = useState('');
  const [batch, setBatch] = useState('');
  const [company, setCompany] = useState('');
  const [role, setRole] = useState('');
  const [skill, setSkill] = useState('');

  const [selectedUserId, setSelectedUserId] = useState<number | null>(
    initialAlumnusId ?? null,
  );

  useEffect(() => {
    if (initialAlumnusId) {
      setSelectedUserId(initialAlumnusId);
      onClearInitialAlumnus();
    }
  }, [initialAlumnusId, onClearInitialAlumnus]);

  const fetchAlumni = async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (department) params.set('department', department);
      if (batch) params.set('batch', batch);
      if (company) params.set('company', company);
      if (role) params.set('role', role);
      if (skill) params.set('skill', skill);
      const query = params.toString();
      const data = await apiRequest<{
        collegeName: string;
        alumni: AlumnusSummary[];
        facets: Facets;
      }>(`/api/alumni${query ? `?${query}` : ''}`);
      setAlumni(data.alumni);
      setFacets(data.facets);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load alumni directory.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchAlumni();
    }, 180);
    return () => clearTimeout(timer);
  }, [search, department, batch, company, role, skill]);

  const clearFilters = () => {
    setSearch('');
    setDepartment('');
    setBatch('');
    setCompany('');
    setRole('');
    setSkill('');
  };

  const hasFilters = Boolean(search || department || batch || company || role || skill);

  return (
    <section className="max-w-7xl mx-auto px-5 sm:px-8 py-12 lg:py-16">
      <div className="max-w-3xl">
        <p className="text-sm font-medium text-[#0F3D3A]">{user.collegeName}</p>
        <h1 className="mt-2 font-serif text-3xl sm:text-4xl font-bold text-[#6C151E]">
          Explore Alumni Mentors
        </h1>
        <p className="mt-2 text-sm sm:text-base text-[#4E332D]">
          Showing verified alumni from your registered college only. Filter by role, company,
          department, batch, or skills to find the right mentor.
        </p>
      </div>

      {/* Search & Filter Bar */}
      <div className="mt-8 bg-[#FAF0E4] border border-[#D8B693] rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="relative">
          <Search className="h-4 w-4 text-[#705049] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, company, job role, or skill..."
            className="w-full rounded-lg border border-[#CFA985] bg-white/85 pl-10 pr-4 py-2.5 text-sm text-[#2B1714]"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <select
            aria-label="Filter by department"
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
            className="rounded-lg border border-[#CFA985] bg-white/85 px-3 py-2 text-sm text-[#2B1714]"
          >
            <option value="">All Departments</option>
            {facets.departments.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by graduation batch"
            value={batch}
            onChange={(e) => setBatch(e.target.value)}
            className="rounded-lg border border-[#CFA985] bg-white/85 px-3 py-2 text-sm text-[#2B1714]"
          >
            <option value="">All Batches</option>
            {facets.batches.map((b) => (
              <option key={b} value={b}>
                Batch of {b}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by company"
            value={company}
            onChange={(e) => setCompany(e.target.value)}
            className="rounded-lg border border-[#CFA985] bg-white/85 px-3 py-2 text-sm text-[#2B1714]"
          >
            <option value="">All Companies</option>
            {facets.companies.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by job role"
            value={role}
            onChange={(e) => setRole(e.target.value)}
            className="rounded-lg border border-[#CFA985] bg-white/85 px-3 py-2 text-sm text-[#2B1714]"
          >
            <option value="">All Job Roles</option>
            {facets.roles.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by skill"
            value={skill}
            onChange={(e) => setSkill(e.target.value)}
            className="rounded-lg border border-[#CFA985] bg-white/85 px-3 py-2 text-sm text-[#2B1714]"
          >
            <option value="">All Skills</option>
            {facets.skills.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center justify-between text-xs text-[#5C403B]">
          <span className="tabular-nums">
            {loading ? 'Searching...' : `${alumni.length} mentor${alumni.length === 1 ? '' : 's'} found`}
          </span>
          {hasFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="font-semibold text-[#6C151E] hover:underline cursor-pointer"
            >
              Clear filters
            </button>
          )}
        </div>
      </div>

      {/* Results Grid */}
      <div className="mt-10">
        {error ? (
          <p className="text-sm text-[#6C151E] bg-[#6C151E]/10 px-4 py-3 rounded-lg">{error}</p>
        ) : !loading && alumni.length === 0 ? (
          <div className="bg-[#FAF0E4] border border-[#D8B693] rounded-2xl p-12 text-center">
            <h2 className="font-serif text-2xl font-semibold text-[#0F3D3A]">
              No matching alumni found
            </h2>
            <p className="mt-2 text-sm text-[#5C403B]">
              {hasFilters
                ? 'Try clearing one or more filters to broaden your search.'
                : `No alumni mentors from ${user.collegeName} have registered yet.`}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {alumni.map((alumnus, idx) => (
              <article
                key={alumnus.userId}
                className="bg-[#FBF3EA] border border-[#D8B693] rounded-2xl p-6 flex flex-col hover:border-[#0F3D3A] transition-colors"
              >
                <div className="flex items-center gap-4">
                  <Avatar
                    name={alumnus.fullName}
                    src={alumnus.avatarUrl}
                    size="lg"
                    tone={idx % 2 === 0 ? 'green' : 'bordeaux'}
                  />
                  <div className="min-w-0">
                    <h2 className="font-serif text-xl font-semibold text-[#2B1714] truncate">
                      {alumnus.fullName}
                    </h2>
                    <p className="text-sm font-medium text-[#0F3D3A] truncate">
                      {alumnus.currentJobRole}
                    </p>
                    <p className="text-sm text-[#5C403B] truncate">{alumnus.currentCompany}</p>
                  </div>
                </div>

                <p className="mt-4 text-xs text-[#5C403B] tabular-nums">
                  {alumnus.department} · Batch of {alumnus.graduationBatch} ·{' '}
                  {alumnus.yearsExperience} yrs exp
                </p>

                {alumnus.salaryPackage && (
                  <p className="mt-1 text-xs font-medium text-[#6C151E] tabular-nums">
                    Package: {alumnus.salaryPackage}
                  </p>
                )}

                <p className="mt-3 text-xs leading-relaxed text-[#462A25]">
                  {alumnus.skills.length > 0
                    ? alumnus.skills.join(' · ')
                    : 'Career mentorship & guidance'}
                </p>

                <div className="mt-auto pt-5 flex items-center justify-between gap-3 border-t border-[#E6CAAE]">
                  <span className="text-xs text-[#0F3D3A] font-medium tabular-nums">
                    {alumnus.openSlotsCount
                      ? `${alumnus.openSlotsCount} open slot${alumnus.openSlotsCount === 1 ? '' : 's'}`
                      : 'Message for time'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedUserId(alumnus.userId)}
                    className="px-4 py-2 rounded-lg bg-[#6C151E] text-[#F5DABF] text-sm font-medium hover:bg-[#520F16] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Connect
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      {selectedUserId && (
        <AlumniDetailModal
          alumniUserId={selectedUserId}
          currentUser={user}
          onClose={() => setSelectedUserId(null)}
          onStartChat={(targetId) => {
            setSelectedUserId(null);
            onStartChat(targetId);
          }}
          onRequestSent={() => {
            fetchAlumni();
          }}
        />
      )}
    </section>
  );
}
