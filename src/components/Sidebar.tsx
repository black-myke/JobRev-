import { PRIMARY_NAV_ITEMS, type AppRoute, type PrimaryRoute } from '../types';

interface SidebarProps {
  currentRoute: AppRoute;
  onNavigate: (route: PrimaryRoute) => void;
  onOpenAdd: () => void;
}

export function Sidebar({ currentRoute, onNavigate, onOpenAdd }: SidebarProps) {
  return (
    <aside
      aria-label="Primary navigation"
      className="hidden md:flex md:flex-col md:w-56 lg:w-60 shrink-0 sticky top-0 h-screen border-r border-rule bg-paper"
    >
      <div className="px-7 pt-8 pb-6 border-b border-rule">
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="font-serif text-[1.625rem] font-medium leading-none tracking-[-0.025em] text-ink hover:text-terracotta transition-colors text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-terracotta rounded-[3px]"
        >
          JobRev
        </button>
      </div>

      <nav className="py-5 flex-1" aria-label="Main sections">
        <ul className="space-y-0.5">
          {PRIMARY_NAV_ITEMS.map((item) => {
            const isActive = currentRoute === item.id;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`w-full min-h-[46px] pr-6 pl-[25px] flex items-center text-left text-[15px] border-l-[3px] transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-terracotta ${
                    isActive
                      ? 'border-terracotta text-terracotta font-medium bg-paper-light/65'
                      : 'border-transparent text-muted hover:text-ink hover:bg-paper-light/40'
                  }`}
                >
                  {item.label}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="mt-auto p-6 border-t border-rule">
        <button
          type="button"
          onClick={onOpenAdd}
          aria-current={currentRoute === 'add' ? 'page' : undefined}
          className={`w-full min-h-[44px] px-4 py-2.5 text-sm font-medium rounded-[3px] transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta ${
            currentRoute === 'add'
              ? 'bg-terracotta-dark text-paper-light'
              : 'bg-terracotta hover:bg-terracotta-dark text-paper-light'
          }`}
        >
          Add application
        </button>
      </div>
    </aside>
  );
}
