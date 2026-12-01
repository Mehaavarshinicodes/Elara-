import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';

export interface GoogleUser {
  sub: string;
  email: string;
  name: string;
  picture?: string;
}

interface AuthContextValue {
  user: GoogleUser | null;
  loading: boolean;
  googleClientId: string;
  googleClientIds: string[];
  setSelectedGoogleClientId: (clientId: string) => void;
  googleConfigured: boolean;
  authError: string | null;
  signInModalOpen: boolean;
  openSignInModal: () => void;
  closeSignInModal: () => void;
  clearAuthError: () => void;
  verifyGoogleCredential: (credential: string) => Promise<boolean>;
  logout: () => Promise<void>;
  refreshAuth: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<GoogleUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [googleClientIds, setGoogleClientIds] = useState<string[]>([]);
  const [googleClientId, setGoogleClientId] = useState('');
  const [googleConfigured, setGoogleConfigured] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [signInModalOpen, setSignInModalOpen] = useState(false);

  const refreshAuth = useCallback(async () => {
    setLoading(true);
    try {
      const [cfgRes, meRes] = await Promise.all([
        fetch('/api/auth/config', { credentials: 'include' }),
        fetch('/api/auth/me', { credentials: 'include' }),
      ]);
      if (cfgRes.ok) {
        const cfg = await cfgRes.json();
        const ids: string[] = Array.isArray(cfg.google_client_ids)
          ? cfg.google_client_ids
          : cfg.google_client_id
            ? [cfg.google_client_id]
            : [];
        setGoogleClientIds(ids);
        setGoogleClientId((prev) => (prev && ids.includes(prev) ? prev : ids[0] || ''));
        setGoogleConfigured(Boolean(cfg.configured));
      }
      if (meRes.ok) {
        const me = await meRes.json();
        setUser(me.authenticated ? me.user : null);
      } else {
        setUser(null);
      }
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshAuth();
  }, [refreshAuth]);

  const verifyGoogleCredential = useCallback(async (credential: string): Promise<boolean> => {
    setAuthError(null);
    try {
      const res = await fetch('/api/auth/google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ credential }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAuthError(data.detail || 'Google Sign-In failed.');
        return false;
      }
      setUser(data.user || null);
      setSignInModalOpen(false);
      return true;
    } catch {
      setAuthError('Unable to reach the Elara authentication server.');
      return false;
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
    } finally {
      setUser(null);
      setAuthError(null);
      if (typeof window !== 'undefined' && window.google?.accounts?.id) {
        window.google.accounts.id.disableAutoSelect();
      }
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        googleClientId,
        googleClientIds,
        setSelectedGoogleClientId: setGoogleClientId,
        googleConfigured,
        authError,
        signInModalOpen,
        openSignInModal: () => {
          setAuthError(null);
          setSignInModalOpen(true);
        },
        closeSignInModal: () => setSignInModalOpen(false),
        clearAuthError: () => setAuthError(null),
        verifyGoogleCredential,
        logout,
        refreshAuth,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside <AuthProvider>');
  }
  return ctx;
}
