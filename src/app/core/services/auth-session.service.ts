import { Injectable } from '@angular/core';
import { AuthSession, AuthUser } from '../models/hotel-api.contract';

/** In-memory guest session. Tokens are not written to localStorage or sessionStorage. */
@Injectable({ providedIn: 'root' })
export class AuthSessionService {
  private session: AuthSession | null = null;

  get accessToken(): string | null { return this.session?.accessToken ?? null; }
  get currentUser(): AuthUser | null { return this.session?.user ?? null; }
  get isAuthenticated(): boolean { return Boolean(this.session?.accessToken); }

  setSession(session: AuthSession): void { this.session = session; }
  clearLocalSession(): void { this.session = null; }
}
