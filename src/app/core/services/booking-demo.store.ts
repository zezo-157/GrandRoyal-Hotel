import { isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, inject } from '@angular/core';

/**
 * Temporary browser-only store for the prototype booking flow.
 * Replace this browser-only adapter with the real booking API workflow when backend endpoints are agreed.
 * It is deliberately named "demo" so it cannot be mistaken for persistence.
 */
@Injectable({ providedIn: 'root' })
export class BookingDemoStore {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly bookingsKey = 'grandRoyalBookings';
  private readonly selectedBookingKey = 'grandRoyalSelectedBooking';

  getBookings<T>(): T[] {
    if (!isPlatformBrowser(this.platformId)) return [];

    try {
      const raw: unknown = JSON.parse(window.localStorage.getItem(this.bookingsKey) ?? '[]');
      return Array.isArray(raw) ? raw as T[] : [];
    } catch {
      return [];
    }
  }

  saveBookings<T>(bookings: T[]): boolean {
    if (!isPlatformBrowser(this.platformId)) return false;
    try {
      window.localStorage.setItem(this.bookingsKey, JSON.stringify(bookings));
      return true;
    } catch {
      // Storage can be unavailable or full; callers must not report success.
      return false;
    }
  }

  getSelectedReference(): string {
    if (!isPlatformBrowser(this.platformId)) return '';
    try {
      return window.localStorage.getItem(this.selectedBookingKey) ?? '';
    } catch {
      return '';
    }
  }

  setSelectedReference(reference: string): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      window.localStorage.setItem(this.selectedBookingKey, reference);
    } catch {
      // Selecting a demo booking is best-effort when browser storage is unavailable.
    }
  }
}
