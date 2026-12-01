export type PrimaryRoute = 'home' | 'applications' | 'toolkit' | 'settings';
export type AppRoute = PrimaryRoute | 'add';

export interface NavItem {
  id: AppRoute;
  label: string;
}

export const SIDEBAR_NAV_ITEMS: NavItem[] = [
  { id: 'home', label: 'Home' },
  { id: 'applications', label: 'Applications' },
  { id: 'add', label: 'Add' },
  { id: 'toolkit', label: 'Toolkit' },
  { id: 'settings', label: 'Settings' },
];
