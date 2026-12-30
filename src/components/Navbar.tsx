import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import type { AppPage, AuthUser } from '../types.ts';

interface NavbarProps {
  currentPage: AppPage;
  user: AuthUser | null;
  unreadMessages: number;
  unreadNotifications: number;
  onNavigate: (page: AppPage, sectionId?: string) => void;
  onSignOut: () => void;
}

export function Navbar({
  currentPage,
  user,
  unreadMessages,
  unreadNotifications,
  onNavigate,
  onSignOut,
}: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleNav = (page: AppPage, sectionId?: string) => {
    setMobileOpen(false);
    onNavigate(page, sectionId);
  };

  const navItems: Array<{ label: string; page: AppPage; sectionId?: string; count?: number }> = !user
    ? [
        { label: 'Home', page: 'home' },
        { label: 'About', page: 'home', sectionId: 'about' },
        { label: 'Explore Alumni', page: 'auth' },
        { label: 'Contact', page: 'home', sectionId: 'contact' },
      ]
    : user.role === 'student'
      ? [
          { label: 'Home', page: 'home' },
          { label: 'Explore Alumni', page: 'explore' },
          { label: 'My Connections', page: 'connections', count: unreadMessages },
          { label: 'My Appointments', page: 'appointments', count: unreadNotifications },
          { label: 'Profile', page: 'profile' },
        ]
      : [
          { label: 'Home', page: 'home' },
          { label: 'My Connections', page: 'connections', count: unreadMessages },
          { label: 'My Appointments', page: 'appointments', count: unreadNotifications },
          { label: 'Profile', page: 'profile' },
        ];

  return (
    <header className="sticky top-0 z-40 bg-[#0F3D3A] text-[#F5DABF] border-b border-[#1D5450]">
      <div className="max-w-7xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => handleNav('home')}
          className="font-serif text-xl sm:text-2xl font-semibold tracking-tight text-[#F5DABF] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Alcon Wide
        </button>

        {/* Zone 2: Concise Single-Line Navigation Links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-6 lg:gap-7"
        >
          {navItems.map((item) => {
            const isActive = currentPage === item.page && !item.sectionId;
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => handleNav(item.page, item.sectionId)}
                className={`relative py-1 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isActive
                    ? 'text-white border-b border-[#F5DABF]'
                    : 'text-[#F5DABF]/85 hover:text-white'
                }`}
              >
                {item.label}
                {item.count && item.count > 0 ? (
                  <span className="ml-1.5 text-xs font-semibold text-[#F5DABF] tabular-nums">
                    ({item.count})
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="hidden md:flex items-center shrink-0">
          {user ? (
            <button
              type="button"
              onClick={onSignOut}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-[#6C151E] text-[#F5DABF] hover:bg-[#520F16] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign Out
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleNav('auth')}
              className="px-5 py-2 text-sm font-medium rounded-lg bg-[#6C151E] text-[#F5DABF] hover:bg-[#520F16] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign In
            </button>
          )}
        </div>

        {/* Mobile menu toggle */}
        <button
          type="button"
          aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
          onClick={() => setMobileOpen((open) => !open)}
          className="md:hidden p-2 rounded-lg text-[#F5DABF] hover:bg-[#1B5450] transition-colors cursor-pointer"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile Dropdown Drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-[#1D5450] bg-[#0A2B29] px-5 py-4 space-y-2">
          {navItems.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => handleNav(item.page, item.sectionId)}
              className="w-full text-left py-2.5 text-sm font-medium text-[#F5DABF] hover:text-white border-b border-[#1D5450]/60 last:border-0 flex items-center justify-between cursor-pointer"
            >
              <span>{item.label}</span>
              {item.count && item.count > 0 ? (
                <span className="text-xs tabular-nums">({item.count})</span>
              ) : null}
            </button>
          ))}
          <div className="pt-2">
            {user ? (
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onSignOut();
                }}
                className="w-full py-2.5 rounded-lg text-sm font-medium bg-[#6C151E] text-[#F5DABF] hover:bg-[#520F16] transition-colors cursor-pointer"
              >
                Sign Out
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleNav('auth')}
                className="w-full py-2.5 rounded-lg text-sm font-medium bg-[#6C151E] text-[#F5DABF] hover:bg-[#520F16] transition-colors cursor-pointer"
              >
                Sign In
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
