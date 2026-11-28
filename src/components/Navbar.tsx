import { LogIn, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { AppPage } from './PersistentStoreCanvas';

interface NavbarProps {
  activePage: AppPage;
  onNavigate: (page: AppPage) => void;
}

const NAV_ITEMS: ReadonlyArray<{ id: AppPage; label: string }> = [
  { id: 'home', label: 'Home' },
  { id: 'workflow', label: 'Workflow' },
  { id: 'project', label: 'Project' },
];

export function Navbar({ activePage, onNavigate }: NavbarProps) {
  const { user, loading, openSignInModal, logout } = useAuth();

  return (
    <header className="fixed top-0 inset-x-0 z-40 h-16 bg-[#FAFAF8]/94 backdrop-blur-sm border-b border-[#E5E7EB]">
      <div className="max-w-6xl mx-auto h-full px-4 sm:px-8 flex items-center justify-between gap-3 sm:gap-8">
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="inline-flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#2563EB] rounded-sm cursor-pointer"
          aria-label="Elara Home"
        >
          <img
            src="/elara-logo.png"
            alt="Elara"
            className="h-7 sm:h-8 w-auto object-contain select-none"
          />
          <span className="hidden md:inline-block h-4 w-px bg-[#E5E7EB]" aria-hidden="true" />
          <span className="hidden md:inline-block text-[11px] font-medium tracking-wide uppercase text-[#4B5563]">
            Privacy Intelligence
          </span>
        </button>

        <div className="flex items-center gap-3.5 sm:gap-7">
          <nav aria-label="Primary navigation" className="flex items-center gap-3.5 sm:gap-7">
            {NAV_ITEMS.map((item) => {
              const isActive = activePage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative py-2 text-[13px] sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#2563EB] rounded-sm ${
                    isActive
                      ? 'text-[#111827]'
                      : 'text-[#4B5563] hover:text-[#111827]'
                  }`}
                >
                  {item.label}
                  <span
                    aria-hidden="true"
                    className={`absolute left-0 right-0 -bottom-[13px] h-[2px] transition-opacity duration-200 ${
                      isActive ? 'bg-[#2563EB] opacity-100' : 'bg-transparent opacity-0'
                    }`}
                  />
                </button>
              );
            })}
          </nav>

          <span className="h-5 w-px bg-[#E5E7EB] hidden sm:inline-block" aria-hidden="true" />

          {!loading &&
            (user ? (
              <div className="flex items-center gap-2.5 shrink-0">
                <div className="flex items-center gap-2 rounded-full border border-[#E5E7EB] bg-white pl-1 pr-2.5 py-1">
                  {user.picture ? (
                    <img
                      src={user.picture}
                      alt={user.name}
                      referrerPolicy="no-referrer"
                      className="w-6 h-6 rounded-full object-cover"
                    />
                  ) : (
                    <span className="w-6 h-6 rounded-full bg-[#2563EB] text-white text-xs font-semibold flex items-center justify-center">
                      {(user.name || user.email).charAt(0).toUpperCase()}
                    </span>
                  )}
                  <span className="hidden sm:inline text-xs font-medium text-[#111827] max-w-[120px] truncate">
                    {user.name}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={logout}
                  title="Sign out"
                  aria-label="Sign out"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#4B5563] hover:text-[#111827] bg-white border border-[#E5E7EB] hover:border-[#D1D5DB] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Sign out</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={openSignInModal}
                className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 text-xs sm:text-[13px] font-medium text-white bg-[#111827] hover:bg-[#2563EB] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Sign in</span>
              </button>
            ))}
        </div>
      </div>
    </header>
  );
}
