import { useState } from 'react';
import { BottomBar } from './components/BottomBar';
import { Sidebar } from './components/Sidebar';
import { ApplicationsPage } from './pages/ApplicationsPage';
import { HomePage } from './pages/HomePage';
import { NewApplicationPage } from './pages/NewApplicationPage';
import { SettingsPage } from './pages/SettingsPage';
import type { AppRoute, PrimaryRoute } from './types';

export default function App() {
  const [currentRoute, setCurrentRoute] = useState<AppRoute>('home');
  const [previousRoute, setPreviousRoute] = useState<PrimaryRoute>('home');

  const handleNavigate = (route: PrimaryRoute) => {
    setPreviousRoute(route);
    setCurrentRoute(route);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const handleOpenAdd = () => {
    if (currentRoute !== 'add') {
      setPreviousRoute(currentRoute);
    }
    setCurrentRoute('add');
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const handleBackFromAdd = () => {
    setCurrentRoute(previousRoute);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  return (
    <div className="min-h-screen bg-paper text-ink flex flex-col md:flex-row">
      <Sidebar
        currentRoute={currentRoute}
        onNavigate={handleNavigate}
        onOpenAdd={handleOpenAdd}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="md:hidden px-5 pt-5 pb-3.5 border-b border-rule flex items-center">
          <button
            type="button"
            onClick={() => handleNavigate('home')}
            className="font-serif text-[1.375rem] font-medium leading-none tracking-[-0.025em] text-ink hover:text-terracotta transition-colors min-h-[44px] flex items-center cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta rounded-[3px]"
          >
            JobRev
          </button>
        </header>

        <main className="flex-1 w-full max-w-4xl px-5 sm:px-8 md:px-12 lg:px-16 pt-7 md:pt-11 pb-28 md:pb-16">
          {currentRoute === 'home' && <HomePage onOpenAdd={handleOpenAdd} />}
          {currentRoute === 'applications' && <ApplicationsPage />}
          {currentRoute === 'settings' && <SettingsPage />}
          {currentRoute === 'add' && (
            <NewApplicationPage onBack={handleBackFromAdd} />
          )}
        </main>
      </div>

      <BottomBar
        currentRoute={currentRoute}
        onNavigate={handleNavigate}
        onOpenAdd={handleOpenAdd}
      />
    </div>
  );
}
