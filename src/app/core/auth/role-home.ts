/** Landing page for each role after sign-in. */
const HOME_BY_ROLE: Record<string, string> = {
  admin: '/admin-dashboard',
  receptionist: '/receptionist-dashboard',
  staff: '/staff-dashboard',
  housekeeping: '/staff-dashboard',
  maintenance: '/staff-dashboard',
  guest: '/guest-dashboard',
};

export function homeForRoles(roles: readonly string[] | undefined): string {
  for (const role of roles ?? []) {
    const home = HOME_BY_ROLE[role.toLowerCase()];
    if (home) return home;
  }
  return '/guest-dashboard';
}
