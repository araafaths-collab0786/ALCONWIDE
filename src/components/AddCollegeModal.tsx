import { useState, type FormEvent } from 'react';
import { Building2, X } from 'lucide-react';
import { apiRequest } from '../lib/api.ts';
import type { CollegeOption } from '../types.ts';

interface AddCollegeModalProps {
  onClose: () => void;
  onAdded: (college: CollegeOption) => void;
}

export function AddCollegeModal({ onClose, onAdded }: AddCollegeModalProps) {
  const [name, setName] = useState('');
  const [city, setCity] = useState('');
  const [domain, setDomain] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{ college: CollegeOption }>('/api/public/colleges', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          city: city.trim() || null,
          domain: domain.trim() || null,
        }),
      });
      onAdded(res.college);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to register college right now.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-college-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md overflow-hidden rounded-3xl border border-[#DFC09F] bg-[#FAF0E4] shadow-2xl">
        <div className="flex items-center justify-between bg-[#0F3D3A] px-6 py-4 text-[#F5DABF]">
          <div className="flex items-center gap-2.5">
            <Building2 className="h-5 w-5 text-[#F5DABF]" />
            <h2 id="add-college-title" className="font-serif text-xl font-semibold">
              Add Partner College
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-full p-1.5 text-[#F5DABF]/80 transition hover:bg-[#174E4A] hover:text-[#F5DABF]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          <p className="text-sm text-[#4A2527]">
            Register your college so students and alumni from your campus can verify their
            affiliation and connect privately on Alcon Wide.
          </p>

          {error && (
            <div className="rounded-xl border border-[#6C151E]/30 bg-[#6C151E]/10 px-3.5 py-2.5 text-sm text-[#6C151E]">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="college-reg-name" className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#0F3D3A]">
              Official College Name *
            </label>
            <input
              id="college-reg-name"
              type="text"
              required
              minLength={3}
              maxLength={160}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., K.S.R College of Engineering"
              className="w-full rounded-xl border border-[#DFC09F] bg-[#FBF3EA] px-3.5 py-2.5 text-sm text-[#1E1412] placeholder-[#4A2527]/45 focus:border-[#0F3D3A] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="college-reg-city" className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#0F3D3A]">
              City / Campus Location
            </label>
            <input
              id="college-reg-city"
              type="text"
              maxLength={100}
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="e.g., Tiruchengode"
              className="w-full rounded-xl border border-[#DFC09F] bg-[#FBF3EA] px-3.5 py-2.5 text-sm text-[#1E1412] placeholder-[#4A2527]/45 focus:border-[#0F3D3A] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="college-reg-domain" className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#0F3D3A]">
              Official Email Domain (Optional)
            </label>
            <input
              id="college-reg-domain"
              type="text"
              maxLength={120}
              value={domain}
              onChange={(e) => setDomain(e.target.value)}
              placeholder="e.g., ksrce.ac.in"
              className="w-full rounded-xl border border-[#DFC09F] bg-[#FBF3EA] px-3.5 py-2.5 text-sm text-[#1E1412] placeholder-[#4A2527]/45 focus:border-[#0F3D3A] focus:outline-none"
            />
            <p className="mt-1 text-xs text-[#4A2527]/80">
              Used to automatically verify student and alumni email affiliations.
            </p>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#DFC09F] px-4 py-2.5 text-sm font-medium text-[#4A2527] transition hover:bg-[#EED3B7]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-[#6C151E] px-5 py-2.5 text-sm font-semibold text-[#F5DABF] transition hover:bg-[#531017] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? 'Registering…' : 'Register College'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
