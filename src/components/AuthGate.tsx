import { ArrowLeft, Lock, ShieldCheck } from 'lucide-react';
import { GoogleSignInButton } from './GoogleSignInButton';

interface AuthGateProps {
  onBackHome: () => void;
}

export function AuthGate({ onBackHome }: AuthGateProps) {
  return (
    <main className="relative z-10 min-h-screen bg-[#FAFAF8] pt-20 pb-16 px-5 sm:px-8 flex items-center justify-center">
      <section
        aria-labelledby="auth-gate-heading"
        className="w-full max-w-lg editorial-panel rounded-2xl p-8 sm:p-11 text-center space-y-6"
      >
        <div className="flex flex-col items-center gap-3">
          <img
            src="/elara-logo.png"
            alt="Elara"
            className="h-8 w-auto object-contain select-none"
          />
          <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 border border-blue-200 px-3 py-1 text-xs font-medium text-[#2563EB]">
            <Lock className="w-3.5 h-3.5" />
            Protected Workspace
          </span>
        </div>

        <div className="space-y-2">
          <h1
            id="auth-gate-heading"
            className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#111827]"
          >
            Sign in to Access Elara Project
          </h1>
          <p className="text-sm text-[#4B5563] leading-relaxed max-w-md mx-auto">
            Live CCTV webcam streaming, role-based staff identification, executive analytics, and
            store event logs require an authenticated Google account.
          </p>
        </div>

        <GoogleSignInButton />

        <div className="flex items-start gap-2 rounded-xl bg-[#FAFAF8] border border-[#E5E7EB] px-4 py-3 text-left text-xs text-[#4B5563]">
          <ShieldCheck className="w-4 h-4 text-[#0D9488] shrink-0 mt-0.5" />
          <span>
            Sessions are verified server-side via Google OAuth 2.0 ID tokens with HttpOnly cookies.
          </span>
        </div>

        <div className="pt-1">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#4B5563] hover:text-[#111827] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Home
          </button>
        </div>
      </section>
    </main>
  );
}
