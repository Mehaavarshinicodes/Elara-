import { useEffect } from 'react';
import { ShieldCheck, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { GoogleSignInButton } from './GoogleSignInButton';

export function AuthModal() {
  const { signInModalOpen, closeSignInModal } = useAuth();

  useEffect(() => {
    if (!signInModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeSignInModal();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [signInModalOpen, closeSignInModal]);

  if (!signInModalOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="elara-signin-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4"
      onClick={closeSignInModal}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-[#E5E7EB] bg-white p-6 sm:p-8 shadow-xl space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1.5">
            <img
              src="/elara-logo.png"
              alt="Elara"
              className="h-6 w-auto object-contain select-none"
            />
            <h2 id="elara-signin-title" className="text-xl font-semibold text-[#111827]">
              Sign in to Elara
            </h2>
            <p className="text-sm text-[#4B5563]">
              Authenticate with Google to access the live CCTV Privacy Intelligence workspace.
            </p>
          </div>
          <button
            type="button"
            onClick={closeSignInModal}
            aria-label="Close sign in dialog"
            className="rounded-lg p-1.5 text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <GoogleSignInButton />

        <div className="flex items-start gap-2 rounded-lg bg-[#FAFAF8] border border-[#E5E7EB] px-3.5 py-2.5 text-xs text-[#4B5563]">
          <ShieldCheck className="w-4 h-4 text-[#0D9488] shrink-0 mt-0.5" />
          <span>
            Elara verifies your Google ID token on the backend and stores only an HttpOnly signed
            session cookie.
          </span>
        </div>
      </div>
    </div>
  );
}
