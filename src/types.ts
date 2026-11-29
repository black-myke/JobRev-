export type PrimaryRoute = 'home' | 'applications' | 'settings';
export type AppRoute = PrimaryRoute | 'add';

export interface NavItem {
  id: PrimaryRoute;
  label: string;
}

export const PRIMARY_NAV_ITEMS: NavItem[] = [
  { id: 'home', label: 'Home' },
  { id: 'applications', label: 'Applications' },
  { id: 'settings', label: 'Settings' },
];
