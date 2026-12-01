import { useCallback, useEffect, useRef, useState } from 'react';
import { BottomBar } from './components/BottomBar';
import type { LegalDocument } from './components/ConsentCheckbox';
import { Sidebar } from './components/Sidebar';
import { useFirebase } from './contexts/FirebaseContext';
import type { ApplicationRecord } from './lib/firebase';
import { ApplicationDetailPage } from './pages/ApplicationDetailPage';
import { ApplicationsPage } from './pages/ApplicationsPage';
import { ConsentPage } from './pages/ConsentPage';
import { HomePage } from './pages/HomePage';
import { LegalPage } from './pages/LegalPage';
import { NewApplicationPage } from './pages/NewApplicationPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { SettingsPage } from './pages/SettingsPage';
import { SignInPage } from './pages/SignInPage';
import { ToolkitPage } from './pages/ToolkitPage';
import type { AppRoute, PrimaryRoute } from './types';

type ParsedLocation =
  | { kind: 'legal'; doc: LegalDocument }
  | { kind: 'not-found' }
  | { kind: 'app'; route: AppRoute; applicationId: string | null };

interface AppHistoryState {
  jobrevInApp?: boolean;
  returnRoute?: PrimaryRoute;
}

function parseLocationPath(pathname: string): ParsedLocation {
  const trimmed = pathname.replace(/\/+$/, '') || '/';
  const lower = trimmed.toLowerCase();

  if (lower === '/terms') {
    return { kind: 'legal', doc: 'terms' };
  }
  if (lower === '/privacy') {
    return { kind: 'legal', doc: 'privacy' };
  }
  if (lower === '/') {
    return { kind: 'app', route: 'home', applicationId: null };
  }
  if (lower === '/applications') {
    return { kind: 'app', route: 'applications', applicationId: null };
  }
  if (lower === '/add') {
    return { kind: 'app', route: 'add', applicationId: null };
  }
  if (lower === '/toolkit') {
    return { kind: 'app', route: 'toolkit', applicationId: null };
  }
  if (lower === '/settings') {
    return { kind: 'app', route: 'settings', applicationId: null };
  }

  const detailMatch = /^\/applications\/([^/]+)$/.exec(trimmed);
  if (detailMatch && detailMatch[1]) {
    try {
      const decodedId = decodeURIComponent(detailMatch[1]);
      if (decodedId.trim().length > 0) {
        return {
          kind: 'app',
          route: 'applications',
          applicationId: decodedId,
        };
      }
    } catch {
      return { kind: 'not-found' };
    }
  }

  return { kind: 'not-found' };
}

function pathForRoute(route: AppRoute, applicationId?: string | null): string {
  if (applicationId) {
    return `/applications/${encodeURIComponent(applicationId)}`;
  }
  switch (route) {
    case 'home':
      return '/';
    case 'applications':
      return '/applications';
    case 'add':
      return '/add';
    case 'toolkit':
      return '/toolkit';
    case 'settings':
      return '/settings';
  }
}

export default function App() {
  const { status, recordActivity } = useFirebase();

  const [locationState, setLocationState] = useState<ParsedLocation>(() =>
    parseLocationPath(window.location.pathname)
  );
  const [previousRoute, setPreviousRoute] = useState<PrimaryRoute>('home');
  const [detailReturnRoute, setDetailReturnRoute] =
    useState<PrimaryRoute>('applications');
  const [detailHasUnsavedChanges, setDetailHasUnsavedChanges] = useState(false);
  const [pendingLeaveAction, setPendingLeaveAction] = useState<
    (() => void) | null
  >(null);
  const [homeNotice, setHomeNotice] = useState<string | null>(null);
  const [applicationsNotice, setApplicationsNotice] = useState<string | null>(
    null
  );
  const [prefillApplicationLink, setPrefillApplicationLink] = useState('');
  const [addFormInstanceKey, setAddFormInstanceKey] = useState(0);
  const [detailCompanyName, setDetailCompanyName] = useState('');
  const prevStatusRef = useRef(status);

  const currentRoute: AppRoute =
    locationState.kind === 'app' ? locationState.route : 'home';
  const selectedApplicationId: string | null =
    locationState.kind === 'app' ? locationState.applicationId : null;

  const pushPath = useCallback(
    (targetPath: string, state: AppHistoryState = { jobrevInApp: true }) => {
      if (window.location.pathname !== targetPath) {
        window.history.pushState(state, '', targetPath);
      }
      setLocationState(parseLocationPath(targetPath));
      window.scrollTo({ top: 0, behavior: 'instant' });
    },
    []
  );

  const replacePath = useCallback(
    (targetPath: string, state: AppHistoryState = {}) => {
      if (window.location.pathname !== targetPath) {
        window.history.replaceState(state, '', targetPath);
      }
      setLocationState(parseLocationPath(targetPath));
      window.scrollTo({ top: 0, behavior: 'instant' });
    },
    []
  );

  useEffect(() => {
    const handlePopState = () => {
      setPendingLeaveAction(null);
      setDetailHasUnsavedChanges(false);
      setLocationState(parseLocationPath(window.location.pathname));
      window.scrollTo({ top: 0, behavior: 'instant' });
    };
    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, []);

  // Whenever the user completes sign-in (or consent) from a signed-out state,
  // send them straight to Home unless they are viewing a public legal page or 404.
  useEffect(() => {
    if (
      status === 'signed-in' &&
      (prevStatusRef.current === 'signed-out' ||
        prevStatusRef.current === 'needs-consent')
    ) {
      const parsed = parseLocationPath(window.location.pathname);
      if (parsed.kind === 'app') {
        setPreviousRoute('home');
        setDetailHasUnsavedChanges(false);
        setPendingLeaveAction(null);
        setHomeNotice(null);
        setApplicationsNotice(null);
        replacePath('/');
      }
    }
    prevStatusRef.current = status;
  }, [status, replacePath]);

  useEffect(() => {
    let title = 'JobRev: Track every job application in one place';
    let allowIndexing = false;

    if (locationState.kind === 'legal') {
      title =
        locationState.doc === 'terms'
          ? 'Terms of Service | JobRev'
          : 'Privacy Policy | JobRev';
      allowIndexing = true;
    } else if (locationState.kind === 'not-found') {
      title = 'Page not found | JobRev';
      allowIndexing = false;
    } else if (status === 'loading') {
      allowIndexing = currentRoute === 'home' && !selectedApplicationId;
    } else if (status === 'signed-out') {
      title = 'Sign in | JobRev';
      allowIndexing = true;
    } else if (status === 'needs-consent') {
      title = 'Sign in | JobRev';
      allowIndexing = false;
    } else if (selectedApplicationId) {
      const trimmedCompany = detailCompanyName.trim();
      title = trimmedCompany
        ? `${trimmedCompany} | JobRev`
        : 'Application | JobRev';
      allowIndexing = false;
    } else {
      switch (currentRoute) {
        case 'home':
          title = 'Home | JobRev';
          break;
        case 'applications':
          title = 'Applications | JobRev';
          break;
        case 'add':
          title = 'Add application | JobRev';
          break;
        case 'toolkit':
          title = 'Toolkit | JobRev';
          break;
        case 'settings':
          title = 'Settings | JobRev';
          break;
      }
      allowIndexing = false;
    }

    document.title = title;

    let robotsMeta = document.querySelector<HTMLMetaElement>(
      'meta[name="robots"]'
    );
    if (!robotsMeta) {
      robotsMeta = document.createElement('meta');
      robotsMeta.name = 'robots';
      document.head.appendChild(robotsMeta);
    }
    robotsMeta.content = allowIndexing ? 'index, follow' : 'noindex';
  }, [
    locationState,
    status,
    currentRoute,
    selectedApplicationId,
    detailCompanyName,
  ]);

  const handleOpenLegal = useCallback(
    (doc: LegalDocument) => {
      pushPath(doc === 'terms' ? '/terms' : '/privacy', { jobrevInApp: true });
    },
    [pushPath]
  );

  const handleBackFromLegal = useCallback(() => {
    const historyState = window.history.state as AppHistoryState | null;
    if (historyState?.jobrevInApp) {
      window.history.back();
      return;
    }
    if (
      window.history.length > 1 &&
      document.referrer.startsWith(window.location.origin)
    ) {
      window.history.back();
      return;
    }
    replacePath('/');
  }, [replacePath]);

  const handleGoHomeFromNotFound = useCallback(() => {
    pushPath('/', { jobrevInApp: true });
  }, [pushPath]);

  const guardUnsavedDetail = useCallback(
    (action: () => void) => {
      if (selectedApplicationId && detailHasUnsavedChanges) {
        setPendingLeaveAction(() => action);
        return;
      }
      action();
    },
    [selectedApplicationId, detailHasUnsavedChanges]
  );

  const handleNavigate = (route: PrimaryRoute) => {
    guardUnsavedDetail(() => {
      setPreviousRoute(route);
      setDetailHasUnsavedChanges(false);
      if (route !== 'home') {
        setHomeNotice(null);
      }
      if (route !== 'applications') {
        setApplicationsNotice(null);
      }
      recordActivity();
      pushPath(pathForRoute(route), { jobrevInApp: true });
    });
  };

  const handleOpenAdd = () => {
    guardUnsavedDetail(() => {
      if (currentRoute !== 'add') {
        setPreviousRoute(currentRoute);
      }
      setDetailHasUnsavedChanges(false);
      setHomeNotice(null);
      setApplicationsNotice(null);
      setPrefillApplicationLink('');
      setAddFormInstanceKey((prev) => prev + 1);
      recordActivity();
      pushPath('/add', {
        jobrevInApp: true,
        returnRoute: currentRoute === 'add' ? previousRoute : currentRoute,
      });
    });
  };

  const handleAddFromSavedLink = (url: string) => {
    guardUnsavedDetail(() => {
      setPreviousRoute('toolkit');
      setDetailHasUnsavedChanges(false);
      setHomeNotice(null);
      setApplicationsNotice(null);
      setPrefillApplicationLink(url);
      setAddFormInstanceKey((prev) => prev + 1);
      recordActivity();
      pushPath('/add', {
        jobrevInApp: true,
        returnRoute: 'toolkit',
      });
    });
  };

  const handleBackFromAdd = () => {
    setPrefillApplicationLink('');
    recordActivity();
    const historyState = window.history.state as AppHistoryState | null;
    if (historyState?.jobrevInApp) {
      window.history.back();
      return;
    }
    pushPath(pathForRoute(previousRoute), { jobrevInApp: true });
  };

  const handleSavedApplication = () => {
    setPrefillApplicationLink('');
    setPreviousRoute('home');
    setDetailHasUnsavedChanges(false);
    setHomeNotice('Saved. Nice work.');
    replacePath('/');
  };

  const handleOpenApplication = (
    applicationId: string,
    returnTo: PrimaryRoute = 'applications'
  ) => {
    setDetailReturnRoute(returnTo);
    setApplicationsNotice(null);
    setHomeNotice(null);
    recordActivity();
    pushPath(pathForRoute('applications', applicationId), {
      jobrevInApp: true,
      returnRoute: returnTo,
    });
  };

  const handleSelectApplication = (application: ApplicationRecord) => {
    handleOpenApplication(application.id, 'applications');
  };

  const handleSelectApplicationFromHome = (application: ApplicationRecord) => {
    handleOpenApplication(application.id, 'home');
  };

  const handleBackFromDetail = () => {
    guardUnsavedDetail(() => {
      setDetailHasUnsavedChanges(false);
      recordActivity();
      const historyState = window.history.state as AppHistoryState | null;
      if (historyState?.jobrevInApp) {
        window.history.back();
        return;
      }
      pushPath(pathForRoute(detailReturnRoute), { jobrevInApp: true });
    });
  };

  const handleDeletedApplication = () => {
    setDetailHasUnsavedChanges(false);
    setPreviousRoute('applications');
    setApplicationsNotice('Deleted.');
    replacePath('/applications');
  };

  const handleConfirmLeave = () => {
    const action = pendingLeaveAction;
    setPendingLeaveAction(null);
    setDetailHasUnsavedChanges(false);
    if (action) {
      action();
    }
  };

  // Public legal pages (/terms and /privacy) are readable immediately without signing in.
  if (locationState.kind === 'legal') {
    return (
      <LegalPage
        document={locationState.doc}
        onBack={handleBackFromLegal}
      />
    );
  }

  // Unknown paths show a simple Page not found screen with a link back to Home.
  if (locationState.kind === 'not-found') {
    return <NotFoundPage onGoHome={handleGoHomeFromNotFound} />;
  }

  // While Firebase checks existing session, render a quiet cream canvas so
  // already signed-in users go straight to Home with no login screen flash.
  if (status === 'loading') {
    return <div className="min-h-screen bg-paper" aria-busy="true" />;
  }

  if (status === 'signed-out' || status === 'needs-consent') {
    return status === 'signed-out' ? (
      <SignInPage onOpenLegal={handleOpenLegal} />
    ) : (
      <ConsentPage />
    );
  }

  return (
    <div className="min-h-screen bg-paper text-ink flex flex-col md:flex-row">
      <Sidebar
        currentRoute={currentRoute}
        onNavigate={handleNavigate}
        onOpenAdd={handleOpenAdd}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="md:hidden px-5 py-3.5 border-b border-rule flex items-center">
          <button
            type="button"
            onClick={() => handleNavigate('home')}
            aria-label="JobRev Home"
            className="inline-flex items-center min-h-[44px] py-1 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta rounded-[3px]"
          >
            <img
              src="/assets/aistudio/jobrev_wide_app_9b656242.png"
              alt="JobRev"
              width={726}
              height={247}
              className="h-8 w-auto block"
            />
          </button>
        </header>

        <main
          className={`flex-1 w-full ${
            currentRoute === 'applications' && !selectedApplicationId
              ? 'max-w-5xl'
              : 'max-w-4xl'
          } px-5 sm:px-8 md:px-12 lg:px-16 pt-7 md:pt-11 pb-28 md:pb-16`}
        >
          {selectedApplicationId ? (
            <ApplicationDetailPage
              applicationId={selectedApplicationId}
              onBack={handleBackFromDetail}
              onDeleted={handleDeletedApplication}
              onDirtyChange={setDetailHasUnsavedChanges}
              onCompanyNameChange={setDetailCompanyName}
            />
          ) : (
            <>
              {currentRoute === 'home' && (
                <HomePage
                  onOpenAdd={handleOpenAdd}
                  onOpenApplications={() => handleNavigate('applications')}
                  onSelectApplication={handleSelectApplicationFromHome}
                  confirmationMessage={homeNotice}
                  onDismissConfirmation={() => setHomeNotice(null)}
                />
              )}
              {currentRoute === 'applications' && (
                <ApplicationsPage
                  onOpenAdd={handleOpenAdd}
                  onSelectApplication={handleSelectApplication}
                  confirmationMessage={applicationsNotice}
                  onDismissConfirmation={() => setApplicationsNotice(null)}
                />
              )}
              {currentRoute === 'toolkit' && (
                <ToolkitPage onAddAsApplication={handleAddFromSavedLink} />
              )}
              {currentRoute === 'settings' && (
                <SettingsPage onOpenLegal={handleOpenLegal} />
              )}
              {currentRoute === 'add' && (
                <NewApplicationPage
                  key={addFormInstanceKey}
                  initialApplicationLink={prefillApplicationLink}
                  onBack={handleBackFromAdd}
                  onSaved={handleSavedApplication}
                />
              )}
            </>
          )}
        </main>
      </div>

      <BottomBar
        currentRoute={currentRoute}
        onNavigate={handleNavigate}
        onOpenAdd={handleOpenAdd}
      />

      {pendingLeaveAction && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="unsaved-leave-title"
          className="fixed inset-0 z-50 bg-ink/40 flex items-center justify-center p-5"
        >
          <div className="w-full max-w-sm bg-paper-light border border-ink rounded-[3px] p-6">
            <h2
              id="unsaved-leave-title"
              className="font-serif text-xl font-medium text-ink leading-snug"
            >
              You have unsaved changes. Leave without saving?
            </h2>

            <div className="mt-6 flex flex-wrap items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setPendingLeaveAction(null)}
                className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 bg-paper hover:bg-rule/45 border border-rule text-ink text-sm font-medium rounded-[3px] transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
              >
                Stay
              </button>
              <button
                type="button"
                onClick={handleConfirmLeave}
                className="inline-flex items-center justify-center min-h-[44px] px-5 py-2 bg-terracotta hover:bg-terracotta/90 text-paper-light text-sm font-medium rounded-[3px] transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
              >
                Leave without saving
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
