import { Booking } from '../database/entities';

/** "GR-00042" — what guests see and type. It is derived from the id, not stored. */
export const referenceFor = (id: number): string => `GR-${String(id).padStart(5, '0')}`;

/** Accepts "GR-00042", "gr-42", "#42" or "42". Returns the id, or null if it is not a reference. */
export function idFromReference(ref: string): number | null {
  const m = /^#?(?:GR-)?(\d{1,9})$/i.exec(ref.trim());
  return m ? Number(m[1]) : null;
}

/** Shape the frontend expects: entity + bookingReference + currency (no password hashes: they are select:false). */
export function toBookingDto(b: Booking, currency: string) {
  return {
    ...b,
    bookingReference: referenceFor(b.bookingId),
    currency,
    payments: (b.payments ?? []).map(p => ({ ...p, currency })),
  };
}
