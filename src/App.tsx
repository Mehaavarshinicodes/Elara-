import { useCallback, useEffect, useState } from 'react';
import { AuthGate } from './components/AuthGate';
import { AuthModal } from './components/AuthModal';
import { LandingContent } from './components/LandingContent';
import { Navbar } from './components/Navbar';
import { AppPage, PersistentStoreCanvas } from './components/PersistentStoreCanvas';
import { ProjectPage } from './components/ProjectPage';
import { WorkflowPage } from './components/WorkflowPage';
import { AuthProvider, useAuth } from './context/AuthContext';

function readPageFromHash(): AppPage {
  if (typeof window === 'undefined') return 'home';
  const raw = window.location.hash.replace(/^#\/?/, '').toLowerCase();
  if (raw === 'workflow') return 'workflow';
  if (raw === 'project') return 'project';
  return 'home';
}

function ElaraShell() {
  const [activePage, setActivePage] = useState<AppPage>(() => readPageFromHash());
  const { user, loading } = useAuth();

  const navigate = useCallback((page: AppPage) => {
    setActivePage(page);
    if (typeof window !== 'undefined') {
      const targetHash = page === 'home' ? '' : `#/${page}`;
      if (window.location.hash !== targetHash) {
        window.history.pushState(null, '', targetHash || window.location.pathname);
      }
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setActivePage(readPageFromHash());
    };
    window.addEventListener('popstate', onPopState);
    window.addEventListener('hashchange', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('hashchange', onPopState);
    };
  }, []);

  return (
    <div className="relative min-h-screen bg-[#FAFAF8] text-[#111827]" data-active-page={activePage}>
      {/* Persistent 3D Retail Supermarket Scene on Home & Project; Workflow renders its own 3D Pipeline */}
      {activePage !== 'workflow' && <PersistentStoreCanvas activePage={activePage} />}

      <Navbar activePage={activePage} onNavigate={navigate} />
      <AuthModal />

      {activePage === 'home' && <LandingContent onNavigate={navigate} />}
      {activePage === 'workflow' && <WorkflowPage />}
      {activePage === 'project' &&
        (loading ? (
          <main className="relative z-10 min-h-screen pt-20 flex items-center justify-center px-5">
            <div className="editorial-panel rounded-2xl px-8 py-6 text-sm text-[#4B5563]">
              Checking authentication status...
            </div>
          </main>
        ) : user ? (
          <ProjectPage onBackHome={() => navigate('home')} onNavigate={navigate} />
        ) : (
          <AuthGate onBackHome={() => navigate('home')} />
        ))}
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <ElaraShell />
    </AuthProvider>
  );
}
