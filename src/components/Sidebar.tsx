import { FileText, Home, Plus, Settings, Wrench } from 'lucide-react';
import { SIDEBAR_NAV_ITEMS, type AppRoute, type PrimaryRoute } from '../types';

interface SidebarProps {
  currentRoute: AppRoute;
  onNavigate: (route: PrimaryRoute) => void;
  onOpenAdd: () => void;
}

function renderNavIcon(route: AppRoute) {
  switch (route) {
    case 'home':
      return <Home size={17} strokeWidth={1.6} aria-hidden="true" />;
    case 'applications':
      return <FileText size={17} strokeWidth={1.6} aria-hidden="true" />;
    case 'add':
      return <Plus size={17} strokeWidth={1.6} aria-hidden="true" />;
    case 'toolkit':
      return <Wrench size={17} strokeWidth={1.6} aria-hidden="true" />;
    case 'settings':
      return <Settings size={17} strokeWidth={1.6} aria-hidden="true" />;
  }
}

export function Sidebar({ currentRoute, onNavigate, onOpenAdd }: SidebarProps) {
  return (
    <aside
      aria-label="Primary navigation"
      className="hidden md:flex md:flex-col md:w-56 lg:w-60 shrink-0 sticky top-0 h-screen border-r border-rule bg-paper"
    >
      <div className="px-7 py-6 border-b border-rule">
        <button
          type="button"
          onClick={() => onNavigate('home')}
          aria-label="JobRev Home"
          className="inline-flex items-center min-h-[44px] py-1 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-terracotta rounded-[3px]"
        >
          <img
            src="/assets/aistudio/jobrev_wide_app_9b656242.png"
            alt="JobRev"
            width={726}
            height={247}
            className="h-8 w-auto block"
          />
        </button>
      </div>

      <nav className="py-5 flex-1" aria-label="Main sections">
        <ul className="space-y-0.5">
          {SIDEBAR_NAV_ITEMS.map((item) => {
            const isActive = currentRoute === item.id;
            const handleClick = () => {
              if (item.id === 'add') {
                onOpenAdd();
              } else {
                onNavigate(item.id);
              }
            };
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={handleClick}
                  aria-current={isActive ? 'page' : undefined}
                  className={`w-full min-h-[46px] pr-6 pl-[25px] flex items-center gap-3 text-left text-[15px] border-l-[3px] transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-terracotta ${
                    isActive
                      ? 'border-terracotta text-terracotta font-medium bg-paper-light/65'
                      : 'border-transparent text-muted hover:text-ink hover:bg-paper-light/40'
                  }`}
                >
                  {renderNavIcon(item.id)}
                  <span>{item.label}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>
    </aside>
  );
}
