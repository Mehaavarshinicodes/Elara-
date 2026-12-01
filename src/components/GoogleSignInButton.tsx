import { useEffect, useRef, useState } from 'react';
import { AlertCircle, ExternalLink, KeyRound } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (options: {
            client_id: string;
            callback: (response: { credential?: string }) => void;
            auto_select?: boolean;
          }) => void;
          renderButton: (
            parent: HTMLElement,
            options: {
              theme?: 'outline' | 'filled_blue' | 'filled_black';
              size?: 'large' | 'medium' | 'small';
              text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
              shape?: 'rectangular' | 'pill' | 'circle' | 'square';
              width?: number;
            },
          ) => void;
          disableAutoSelect: () => void;
        };
      };
    };
  }
}

const GSI_SCRIPT_ID = 'google-identity-services-script';
let gsiScriptPromise: Promise<void> | null = null;

function loadGoogleIdentityScript(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.google?.accounts?.id) return Promise.resolve();
  if (gsiScriptPromise) return gsiScriptPromise;

  gsiScriptPromise = new Promise((resolve, reject) => {
    const existing = document.getElementById(GSI_SCRIPT_ID) as HTMLScriptElement | null;
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Failed to load Google Sign-In')), {
        once: true,
      });
      return;
    }

    const script = document.createElement('script');
    script.id = GSI_SCRIPT_ID;
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gsiScriptPromise = null;
      reject(new Error('Failed to load Google Identity Services script.'));
    };
    document.head.appendChild(script);
  });

  return gsiScriptPromise;
}

interface GoogleSignInButtonProps {
  onSuccess?: () => void;
}

export function GoogleSignInButton({ onSuccess }: GoogleSignInButtonProps) {
  const {
    googleClientId,
    googleClientIds,
    setSelectedGoogleClientId,
    googleConfigured,
    verifyGoogleCredential,
    authError,
  } = useAuth();
  const btnContainerRef = useRef<HTMLDivElement | null>(null);
  const [scriptError, setScriptError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);

  useEffect(() => {
    if (!googleConfigured || !googleClientId) return;
    let cancelled = false;

    loadGoogleIdentityScript()
      .then(() => {
        if (cancelled || !btnContainerRef.current || !window.google?.accounts?.id) return;
        btnContainerRef.current.innerHTML = '';
        window.google.accounts.id.initialize({
          client_id: googleClientId,
          callback: async (response) => {
            if (!response.credential) return;
            setVerifying(true);
            const ok = await verifyGoogleCredential(response.credential);
            setVerifying(false);
            if (ok) {
              onSuccess?.();
            }
          },
        });
        window.google.accounts.id.renderButton(btnContainerRef.current, {
          theme: 'outline',
          size: 'large',
          text: 'continue_with',
          shape: 'rectangular',
          width: 300,
        });
      })
      .catch((err) => {
        if (!cancelled) {
          setScriptError(err instanceof Error ? err.message : 'Unable to load Google Sign-In.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [googleClientId, googleConfigured, onSuccess, verifyGoogleCredential]);

  if (!googleConfigured) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50/90 p-4 text-left space-y-2.5">
        <div className="flex items-center gap-2 text-sm font-semibold text-amber-950">
          <KeyRound className="w-4 h-4 text-amber-700 shrink-0" />
          <span>Google OAuth Client ID Required</span>
        </div>
        <p className="text-xs text-amber-900 leading-relaxed">
          To enable Google Sign-In, create a Web OAuth 2.0 Client ID in Google Cloud Console with
          authorized origin <code className="font-mono bg-amber-100 px-1 py-0.5 rounded">http://localhost:3000</code>,
          then add it to <code className="font-mono bg-amber-100 px-1 py-0.5 rounded">Elara/.env</code>:
        </p>
        <pre className="rounded-lg bg-slate-900 text-slate-100 px-3 py-2 text-[11px] font-mono overflow-x-auto">
          GOOGLE_CLIENT_ID=&quot;your-client-id.apps.googleusercontent.com&quot;
        </pre>
        <div className="flex items-center justify-between pt-1">
          <span className="text-[11px] text-amber-800">Restart the Elara backend after saving .env</span>
          <a
            href="https://console.cloud.google.com/apis/credentials"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:underline"
          >
            Cloud Console
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {googleClientIds.length > 1 && (
        <div className="text-left">
          <label className="block text-[11px] font-medium text-[#4B5563] mb-1">
            Google OAuth Client
          </label>
          <select
            value={googleClientId}
            onChange={(e) => setSelectedGoogleClientId(e.target.value)}
            className="w-full rounded-lg border border-[#D1D5DB] bg-white px-2.5 py-1.5 font-mono text-xs text-[#111827]"
          >
            {googleClientIds.map((cid, idx) => (
              <option key={cid} value={cid}>
                Client {idx + 1}: {cid.slice(0, 28)}...
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="flex justify-center min-h-[44px]">
        <div ref={btnContainerRef} aria-label="Continue with Google" />
      </div>

      {verifying && (
        <p className="text-center text-xs text-[#4B5563]">Verifying Google session...</p>
      )}

      {(authError || scriptError) && (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-800">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
          <span>{authError || scriptError}</span>
        </div>
      )}
    </div>
  );
}
