/** Types and lookup tables used by more than one feature. */
export type BookingRecord = {
  reference?: string; status?: string; checkIn?: string; checkOut?: string; roomType?: string;
  guests?: string | number; guestName?: string; fullName?: string; guestEmail?: string; email?: string;
  guestPhone?: string; phone?: string; nationality?: string; specialRequests?: string; priceAtBooking?: number; currency?: string;
  [key: string]: unknown;
};

export const ROOM_INFO: Record<string, { name: string; description: string; image: string; features: string }> = {
  deluxe: { name: 'Deluxe Room', description: 'Luxury accommodation with elegant interiors.', image: 'https://images.unsplash.com/photo-1611892440504-42a792e24d32?auto=format&fit=crop&w=1000&q=85', features: 'Comfortable Stay · King Bed · Free Wi-Fi' },
  executive: { name: 'Executive Suite', description: 'Premium comfort with exclusive facilities.', image: 'https://images.unsplash.com/photo-1590490359683-658d3d23f972?auto=format&fit=crop&w=1000&q=85', features: 'Premium Stay · King Bed · Free Wi-Fi' },
  presidential: { name: 'Royal Presidential Suite', description: 'The ultimate luxury experience and privacy.', image: 'https://images.unsplash.com/photo-1616486338812-3dadae4b4ace?auto=format&fit=crop&w=1000&q=85', features: 'Luxury Suite · King Bed · Exclusive Facilities' }
};

export const DEPARTMENT_ROLE: Record<string, string> = { Reception: 'Receptionist', Housekeeping: 'Housekeeping', Maintenance: 'Maintenance', Restaurant: 'Staff', Management: 'Admin' };
export const roleForDepartment = (department: string): string => DEPARTMENT_ROLE[department] ?? 'Staff';
export const departmentForRole = (role: string): string => Object.entries(DEPARTMENT_ROLE).find(([, r]) => r === role)?.[0] ?? role;
