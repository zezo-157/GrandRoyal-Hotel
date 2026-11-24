import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { AppConfig } from '../app.config';
import { Principal } from '../auth/auth.types';
import { nightsBetween } from '../common/dates';
import { idFromReference } from '../bookings/booking.mapper';
import { BookingsService } from '../bookings/bookings.service';
import { HotelPolicy, RoomType } from '../database/entities';
import { GuestServicesService } from '../guest-services/guest-services.service';
import { AvailabilityService } from '../rooms/availability.service';
import { ToolSpec } from './llm.client';

const DAY = { type: 'string', description: 'YYYY-MM-DD' };
export const SERVICE_TYPES = ['room-service', 'housekeeping', 'laundry', 'maintenance', 'special-request', 'concierge'];

export const TOOLS: ToolSpec[] = [
  { name: 'get_room_types', description: 'List the hotel room types with capacity and price per night (tax included).', parameters: { type: 'object', properties: {} } },
  { name: 'get_policies', description: 'Hotel policies (check-in/out times, cancellation, pets, smoking...).', parameters: { type: 'object', properties: {} } },
  { name: 'search_availability', description: 'Which room types are free for a stay, with total price. Use before suggesting or booking.', parameters: { type: 'object', required: ['checkInDate', 'checkOutDate', 'guestsCount'], properties: { checkInDate: DAY, checkOutDate: DAY, guestsCount: { type: 'integer' }, roomTypeId: { type: 'integer' } } } },
  { name: 'get_my_bookings', description: "The signed-in guest's own bookings. Needs a signed-in guest.", parameters: { type: 'object', properties: {} } },
  { name: 'get_cancellation_terms', description: 'What cancelling one of the guest\'s own bookings would cost/refund right now (read only).', parameters: { type: 'object', required: ['bookingReference'], properties: { bookingReference: { type: 'string', description: 'like GR-00042' } } } },
  { name: 'create_booking', description: 'Hold a room for the signed-in guest (unpaid, expires soon; guest pays on the website). Only after the guest agreed to the exact room type and dates. Pass a roomId taken from search_availability.', parameters: { type: 'object', required: ['roomId', 'checkInDate', 'checkOutDate', 'guestsCount'], properties: { roomId: { type: 'integer' }, checkInDate: DAY, checkOutDate: DAY, guestsCount: { type: 'integer' }, specialRequests: { type: 'string' } } } },
  { name: 'create_service_request', description: 'Log a service request or problem for one of the guest\'s own active stays (Confirmed or CheckedIn).', parameters: { type: 'object', required: ['bookingReference', 'requestType', 'description'], properties: { bookingReference: { type: 'string' }, requestType: { type: 'string', enum: SERVICE_TYPES }, description: { type: 'string' } } } },
];

type B = { bookingReference: string; checkInDate: string; checkOutDate: string; bookingStatus: string; guestsCount: number; priceAtBooking: number; currency: string; specialRequests?: string | null; room?: { roomNumber?: string; roomType?: { typeName?: string } }; payments?: { status: string }[] };
/** Only what the concierge needs (no ids of people, no internal fields). */
const slim = (b: B) => ({ bookingReference: b.bookingReference, status: b.bookingStatus, checkInDate: b.checkInDate, checkOutDate: b.checkOutDate, guestsCount: b.guestsCount, roomType: b.room?.roomType?.typeName, roomNumber: b.room?.roomNumber, totalPrice: Number(b.priceAtBooking), currency: b.currency, paymentStatus: b.payments?.at(-1)?.status ?? 'none' });
const cut = (v: unknown) => { const s = JSON.stringify(v); return s.length > 6000 ? s.slice(0, 6000) + '…(truncated)' : s; };

/** Every tool runs with the CALLER's identity. The model never chooses whose data it reads. */
@Injectable()
export class ChatbotTools {
  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly cfg: ConfigService<AppConfig, true>,
    private readonly availability: AvailabilityService,
    private readonly bookings: BookingsService,
    private readonly services: GuestServicesService,
  ) {}

  async run(name: string, rawArgs: string, user: Principal | undefined): Promise<string> {
    let args: Record<string, unknown> = {};
    try { args = rawArgs ? JSON.parse(rawArgs) : {}; } catch { return cut({ error: 'Invalid arguments.' }); }
    try { return cut(await this.dispatch(name, args, user)); }
    catch (e) {
      const r = (e as { getResponse?: () => unknown }).getResponse?.() as { message?: string; code?: string } | undefined;
      return cut({ error: r?.message ?? 'Something went wrong.', code: r?.code });
    }
  }

  private guestOnly(user: Principal | undefined): asserts user is Principal {
    if (!user || user.type !== 'guest') throw Object.assign(new Error('login'), { getResponse: () => ({ code: 'LOGIN_REQUIRED', message: 'The guest must sign in (or register) on the website first.' }) });
  }
  private str = (v: unknown) => (typeof v === 'string' ? v : '');
  private int = (v: unknown) => (Number.isInteger(v) ? (v as number) : Number.parseInt(String(v), 10));

  private async dispatch(name: string, a: Record<string, unknown>, user: Principal | undefined): Promise<unknown> {
    const currency = this.cfg.get('currency', { infer: true });
    switch (name) {
      case 'get_room_types': {
        const t = await this.ds.getRepository(RoomType).find({ order: { basePrice: 'ASC' } });
        return t.map(x => ({ roomTypeId: x.roomTypeId, name: x.typeName, capacity: x.capacity, pricePerNight: Number(x.basePrice), currency }));
      }
      case 'get_policies': {
        const p = await this.ds.getRepository(HotelPolicy).find({ where: { isActive: true }, order: { policyId: 'ASC' } });
        return p.map(x => ({ type: x.policyType, text: x.policyText }));
      }
      case 'search_availability': {
        const ci = this.str(a.checkInDate), co = this.str(a.checkOutDate);
        const rooms = await this.availability.findAvailable({ checkInDate: ci, checkOutDate: co, guestsCount: this.int(a.guestsCount), roomTypeId: a.roomTypeId ? this.int(a.roomTypeId) : undefined });
        const nights = nightsBetween(ci, co);
        const by = new Map<number, { roomTypeId: number; name: string; pricePerNight: number; totalPrice: number; nights: number; currency: string; availableRooms: number; roomId: number }>();
        for (const r of rooms) {
          const g = by.get(r.roomTypeId);
          if (g) g.availableRooms++;
          else by.set(r.roomTypeId, { roomTypeId: r.roomTypeId, name: r.roomType.typeName, pricePerNight: Number(r.roomType.basePrice), totalPrice: Number(r.roomType.basePrice) * nights, nights, currency, availableRooms: 1, roomId: r.roomId });
        }
        return { checkInDate: ci, checkOutDate: co, options: [...by.values()] };
      }
      case 'get_my_bookings': { this.guestOnly(user); return ((await this.bookings.mine(user)) as unknown as B[]).map(slim); }
      case 'get_cancellation_terms': {
        this.guestOnly(user);
        const id = idFromReference(this.str(a.bookingReference));
        if (id === null) return { error: 'Booking not found.' };
        return this.bookings.cancellationQuote(user, id);
      }
      case 'create_booking': {
        this.guestOnly(user);
        const res = await this.bookings.create(user, {
          roomId: this.int(a.roomId), checkInDate: this.str(a.checkInDate), checkOutDate: this.str(a.checkOutDate), guestsCount: this.int(a.guestsCount),
          ...(this.str(a.specialRequests) ? { specialRequests: this.str(a.specialRequests).slice(0, 1000) } : {}),
        });
        return { booking: slim(res.booking as unknown as B), nextStep: `Booking is held for ${this.cfg.get('pendingHoldMinutes', { infer: true })} minutes. The guest must open "My reservations" on the website to pay and confirm it.` };
      }
      case 'create_service_request': {
        this.guestOnly(user);
        const type = this.str(a.requestType);
        if (!SERVICE_TYPES.includes(type)) return { error: 'Unknown request type.' };
        return this.services.create(user, { bookingReference: this.str(a.bookingReference), requestType: type, description: this.str(a.description).slice(0, 2000) });
      }
      default: return { error: 'Unknown tool.' };
    }
  }
}
