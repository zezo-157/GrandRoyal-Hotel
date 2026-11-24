import { Role } from '../database/enums';

/** Who is making the request. Guests and staff live in different tables, so we keep the type. */
export interface Principal {
  subjectId: number;
  type: 'guest' | 'staff';
  role: Role;
  email: string;
}

export interface AuthUser {
  /** For staff this holds the staffId (the frontend contract has one id field). Use `roles` to tell them apart. */
  guestId: number;
  fullName: string;
  email: string;
  phone: string;
  nationalityId: number;
  roles: string[];
}

export interface AuthSession { accessToken: string; expiresIn: number; user: AuthUser }
