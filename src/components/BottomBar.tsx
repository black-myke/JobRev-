import type { AppRoute, PrimaryRoute } from '../types';

interface BottomBarProps {
  currentRoute: AppRoute;
  onNavigate: (route: PrimaryRoute) => void;
  onOpenAdd: () => void;
}

export function BottomBar({ currentRoute, onNavigate, onOpenAdd }: BottomBarProps) {
  const tabClass = (route: PrimaryRoute) => {
    const isActive = currentRoute === route;
    return `relative flex items-center justify-center min-h-[56px] px-1 text-[13px] transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-terracotta ${
      isActive ? 'text-terracotta font-medium' : 'text-muted hover:text-ink'
    }`;
  };

  return (
    <nav
      aria-label="Mobile navigation"
      className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-paper-light border-t border-rule pb-[env(safe-area-inset-bottom)]"
    >
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)_72px_minmax(0,1fr)] items-stretch h-16 max-w-lg mx-auto">
        <button
          type="button"
          onClick={() => onNavigate('home')}
          aria-current={currentRoute === 'home' ? 'page' : undefined}
          className={`${tabClass('home')} gap-1.5`}
        >
          {currentRoute === 'home' && (
            <span
              aria-hidden="true"
              className="absolute top-0 inset-x-4 h-[2px] bg-terracotta"
            />
          )}
          <img
            src="/assets/aistudio/jobrev_icon_app_87dba6ba.png"
            alt=""
            aria-hidden="true"
            width={769}
            height={1104}
            className="h-5 w-auto block shrink-0"
          />
          <span>Home</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('applications')}
          aria-current={currentRoute === 'applications' ? 'page' : undefined}
          className={tabClass('applications')}
        >
          {currentRoute === 'applications' && (
            <span
              aria-hidden="true"
              className="absolute top-0 inset-x-4 h-[2px] bg-terracotta"
            />
          )}
          <span>Applications</span>
        </button>

        <div className="flex items-center justify-center">
          <button
            type="button"
            onClick={onOpenAdd}
            aria-label="Add application"
            aria-current={currentRoute === 'add' ? 'page' : undefined}
            className={`-mt-6 w-[52px] h-[52px] rounded-full flex items-center justify-center border-[3px] border-paper transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta ${
              currentRoute === 'add'
                ? 'bg-terracotta/90 text-paper-light'
                : 'bg-terracotta hover:bg-terracotta/90 active:bg-terracotta/90 text-paper-light'
            }`}
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 20 20"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M10 3.5V16.5M3.5 10H16.5"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="square"
              />
            </svg>
          </button>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('settings')}
          aria-current={currentRoute === 'settings' ? 'page' : undefined}
          className={tabClass('settings')}
        >
          {currentRoute === 'settings' && (
            <span
              aria-hidden="true"
              className="absolute top-0 inset-x-4 h-[2px] bg-terracotta"
            />
          )}
          <span>Settings</span>
        </button>
      </div>
    </nav>
  );
}
