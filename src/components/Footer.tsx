import type { AppPage, AuthUser } from '../types.ts';

interface FooterProps {
  user: AuthUser | null;
  onNavigate: (page: AppPage, sectionId?: string) => void;
}

export function Footer({ user, onNavigate }: FooterProps) {
  return (
    <footer className="bg-[#0F3D3A] text-[#F5DABF] border-t border-[#1D5450]">
      <div className="max-w-7xl mx-auto px-5 sm:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-10 pb-10 border-b border-[#1F5652]">
          <div>
            <p className="font-serif text-2xl font-semibold text-[#F5DABF]">Alcon Wide</p>
            <p className="mt-3 text-sm leading-relaxed text-[#F5DABF]/80 max-w-xs">
              Connecting students with alumni from their own college for honest career
              conversations, scheduled mentorship, and lasting guidance.
            </p>
          </div>

          <div>
            <h3 className="font-serif text-base font-semibold text-white">Navigation</h3>
            <ul className="mt-3 space-y-2 text-sm text-[#F5DABF]/80">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('home')}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  Home
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('home', 'about')}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  About
                </button>
              </li>
              <li>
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
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  {user?.role === 'alumni' ? 'Connections' : 'Explore Alumni'}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('home', 'contact')}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  Contact
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="font-serif text-base font-semibold text-white">Reach Out</h3>
            <p className="mt-3 text-sm text-[#F5DABF]/80">
              mentorship@alconwide.edu
            </p>
            <p className="mt-1 text-sm text-[#F5DABF]/80">
              Alumni Relations &amp; Student Guidance Office
            </p>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-[#F5DABF]/70">
          <span>© {new Date().getFullYear()} Alcon Wide. All rights reserved.</span>
          <span>College-verified alumni mentorship network.</span>
        </div>
      </div>
    </footer>
  );
}
