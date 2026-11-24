/** Which menu / banner / footer a URL gets. One place instead of 28 copied headers. */
export type Portal = 'public' | 'admin' | 'reception' | 'staff';

export interface NavLink { label: string; path: string; exact?: boolean; }

export const PUBLIC_LINKS: NavLink[] = [
  { label: 'Home', path: '/', exact: true },
  { label: 'About', path: '/about' },
  { label: 'Rooms & Suites', path: '/rooms' },
  { label: 'Contact', path: '/contact' },
];

export const PORTAL_LINKS: Record<Exclude<Portal, 'public'>, NavLink[]> = {
  admin: [
    { label: 'Dashboard', path: '/admin-dashboard' },
    { label: 'Rooms', path: '/room-management' },
    { label: 'Bookings', path: '/booking-management' },
    { label: 'Staff', path: '/staff-management' },
    { label: 'Policies', path: '/policy-management' },
    { label: 'Services', path: '/service-requests-management' },
    { label: 'Password', path: '/change-password' },
  ],
  reception: [
    { label: 'Dashboard', path: '/receptionist-dashboard' },
    { label: 'Bookings', path: '/booking-management' },
    { label: 'Invoices', path: '/invoice-management' },
    { label: 'Password', path: '/change-password' },
  ],
  staff: [
    { label: 'Dashboard', path: '/staff-dashboard' },
    { label: 'Hotel Home', path: '/', exact: true },
    { label: 'Password', path: '/change-password' },
  ],
};

export const ANNOUNCEMENT: Record<Portal, string> = {
  public: 'WELCOME TO GRAND ROYAL HOTEL',
  admin: 'GRAND ROYAL HOTEL - ADMINISTRATION',
  reception: 'GRAND ROYAL HOTEL - FRONT DESK',
  staff: 'GRAND ROYAL HOTEL STAFF PORTAL',
};

const ADMIN_PATHS = ['admin-dashboard', 'room-management', 'staff-management', 'policy-management', 'service-requests-management'];
const RECEPTION_PATHS = ['receptionist-dashboard', 'invoice-management'];
const AUTH_PATHS = ['login', 'register', 'forgot-password', 'reset-password', 'change-password'];

export function portalFor(url: string, roles: readonly string[]): Portal {
  const first = url.split(/[?#]/)[0].split('/').filter(Boolean)[0] ?? '';
  if (ADMIN_PATHS.includes(first)) return 'admin';
  if (RECEPTION_PATHS.includes(first)) return 'reception';
  if (first === 'staff-dashboard') return 'staff';
  if (first === 'change-password') {
    const r = roles.map(x => x.toLowerCase());
    return r.includes('admin') ? 'admin' : r.includes('receptionist') ? 'reception' : r.some(x => ['staff', 'housekeeping', 'maintenance'].includes(x)) ? 'staff' : 'public';
  }
  if (first === 'booking-management') {
    return roles.some(r => r.toLowerCase() === 'receptionist') ? 'reception' : 'admin';
  }
  return 'public';
}

export type FooterVariant = 'brand' | 'auth' | 'booking' | 'simple';

export function footerFor(url: string, portal: Portal): FooterVariant {
  const first = url.split(/[?#]/)[0].split('/').filter(Boolean)[0] ?? '';
  if (portal !== 'public') return 'simple';
  if (AUTH_PATHS.includes(first)) return 'auth';
  if (first === 'booking') return 'booking';
  if (['guest-dashboard', 'booking-history', 'booking-details', 'cancel-booking', 'modify-booking', 'hotel-services', 'my-service-requests', 'feedback'].includes(first)) return 'simple';
  return 'brand';
}
