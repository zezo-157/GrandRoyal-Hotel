import { BadRequestException } from '@nestjs/common';

/** Dates in this API are plain "YYYY-MM-DD" strings (no time, no timezone surprises). */
const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

export function isRealDay(value: string): boolean {
  const m = DAY.exec(value);
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
}

/** Today's date in the hotel's timezone (Egypt by default), not the server's. */
export function today(timeZone: string): string {
  return new Date().toLocaleDateString('en-CA', { timeZone });
}

export function nightsBetween(checkIn: string, checkOut: string): number {
  return Math.round((Date.parse(checkOut) - Date.parse(checkIn)) / MS_PER_DAY);
}

export const MAX_STAY_NIGHTS = 30;

/** Throws a clear 400 if the stay dates are unusable. Used by availability search AND booking. */
export function assertValidStay(checkIn: string, checkOut: string, timeZone: string): void {
  const fail = (message: string): never => { throw new BadRequestException({ code: 'VALIDATION_ERROR', message }); };
  if (!isRealDay(checkIn) || !isRealDay(checkOut)) fail('Dates must be real calendar dates in YYYY-MM-DD format.');
  if (checkIn < today(timeZone)) fail('Check-in date cannot be in the past.');
  if (checkOut <= checkIn) fail('Check-out must be after check-in.');
  if (nightsBetween(checkIn, checkOut) > MAX_STAY_NIGHTS) fail(`Stays are limited to ${MAX_STAY_NIGHTS} nights.`);
}
