import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { randomBytes } from 'crypto';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { AppConfig } from '../app.config';
import { Principal } from '../auth/auth.types';
import { assertValidStay, nightsBetween, today } from '../common/dates';
import { Booking, Guest, HotelPolicy, Nationality, Payment, Room } from '../database/entities';
import { BookingStatus, PaymentStatus, Role, RoomStatus } from '../database/enums';
import { PaymentsService } from '../payments/payments.service';
import { RefundsService } from '../payments/refunds.service';
import { DiscountsService } from '../discounts/discounts.service';
import { toBookingDto, idFromReference } from './booking.mapper';
import { CancelBookingDto, CreateBookingDto, ModifyBookingDto } from './bookings.dto';

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const isStaff = (u: Principal) => u.role === Role.Admin || u.role === Role.Receptionist;

@Injectable()
export class BookingsService {
  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    @InjectRepository(Booking) private readonly bookings: Repository<Booking>,
    @InjectRepository(Guest) private readonly guests: Repository<Guest>,
    private readonly discounts: DiscountsService,
    private readonly cfg: ConfigService<AppConfig, true>,
    private readonly refunds: RefundsService,
    private readonly payments: PaymentsService,
  ) {}

  get currency(): string { return this.cfg.get('currency', { infer: true }); }
  private dto(b: Booking) { return toBookingDto(b, this.currency); }

  async create(user: Principal, body: CreateBookingDto) {
    assertValidStay(body.checkInDate, body.checkOutDate, this.cfg.get('hotelTimezone', { infer: true }));
    const nights = nightsBetween(body.checkInDate, body.checkOutDate);

    const booking = await this.ds.transaction(async tx => {
      const room = await tx.getRepository(Room).findOne({ where: { roomId: body.roomId } });
      if (!room || !room.isActive || room.status === RoomStatus.Maintenance)
        throw new UnprocessableEntityException({ code: 'ROOM_UNAVAILABLE', message: 'This room is not available.' });
      if (body.guestsCount > room.roomType.capacity)
        throw new UnprocessableEntityException({ code: 'CAPACITY_EXCEEDED', message: `This room fits at most ${room.roomType.capacity} guests.` });

      const guestId = await this.resolveGuest(tx.getRepository(Guest), user, body);

      // The price is ALWAYS computed here; the browser never tells us the amount.
      const subtotal = room.roomType.basePrice * nights;
      let price = subtotal;
      let discountId: number | null = null;
      if (body.discountCode) {
        const d = await this.discounts.check(body.discountCode, subtotal, body.checkInDate);
        if (!d.valid) throw new BadRequestException({ code: 'INVALID_DISCOUNT', message: d.reason });
        price = d.finalAmount;
        discountId = d.discount!.discountId;
      }

      // If someone else grabbed the room first, the database's EXCLUDE constraint rejects this insert -> 409 ROOM_UNAVAILABLE.
      const saved = await tx.getRepository(Booking).save(tx.getRepository(Booking).create({
        guestId, roomId: room.roomId, checkInDate: body.checkInDate, checkOutDate: body.checkOutDate,
        bookingStatus: BookingStatus.Pending, guestsCount: body.guestsCount, priceAtBooking: price,
        discountId, specialRequests: body.specialRequests?.trim() || null,
      }));
      return saved.bookingId;
    });
    return { booking: this.dto(await this.load(booking)), paymentRequired: true };
  }

  /** Guests book as themselves. Staff book for a walk-in guest: found by email or created on the spot. */
  private async resolveGuest(repo: Repository<Guest>, user: Principal, body: CreateBookingDto): Promise<number> {
    if (user.type === 'guest') return user.subjectId;
    if (!isStaff(user)) throw new ForbiddenException({ code: 'FORBIDDEN', message: 'You cannot create bookings.' });
    if (!body.email || !body.fullName || !body.phone || !body.nationalityId)
      throw new BadRequestException({ code: 'VALIDATION_ERROR', message: 'Guest name, email, phone and nationality are required when booking for a guest.' });
    const email = body.email.trim().toLowerCase();
    const existing = await repo.findOne({ where: { email } });
    if (existing) return existing.guestId;
    if (!(await this.ds.getRepository(Nationality).exist({ where: { nationalityId: body.nationalityId } })))
      throw new BadRequestException({ code: 'VALIDATION_ERROR', message: 'Unknown nationality.' });
    // Walk-in guests get a random unusable password; they can claim the account later via "forgot password".
    const passwordHash = await bcrypt.hash(randomBytes(24).toString('hex'), 12);
    const g = await repo.save(repo.create({ fullName: body.fullName.trim(), email, phone: body.phone.trim(), nationalityId: body.nationalityId, passwordHash }));
    return g.guestId;
  }

  private async load(id: number): Promise<Booking> {
    const b = await this.bookings.findOne({ where: { bookingId: id }, relations: { payments: true }, order: { payments: { paymentId: 'ASC' } } });
    if (!b) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Booking not found.' });
    return b;
  }

  /** Owner or Admin/Receptionist. Anyone else gets 404 (not 403), so ids cannot be probed. */
  async getVisible(user: Principal, id: number) {
    const b = await this.bookings.findOne({ where: { bookingId: id }, relations: { payments: true }, order: { payments: { paymentId: 'ASC' } } });
    if (!b || (!isStaff(user) && !(user.type === 'guest' && b.guestId === user.subjectId)))
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Booking not found.' });
    return this.dto(b);
  }

  async getByReference(user: Principal, ref: string) {
    const id = idFromReference(ref);
    if (id === null) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Booking not found.' });
    return this.getVisible(user, id);
  }

  async mine(user: Principal) {
    const list = await this.bookings.find({ where: { guestId: user.subjectId }, relations: { payments: true }, order: { bookingId: 'DESC' } });
    return list.map(b => this.dto(b));
  }

  async all() {
    const list = await this.bookings.find({ relations: { payments: true }, order: { bookingId: 'DESC' }, take: 500 });
    return list.map(b => this.dto(b));
  }

  // ---------- cancellation ----------
  /** Policy: Pending = free. Confirmed = free until 2 days before check-in, after that the first night is charged. */
  private feeFor(b: Booking, tz: string): number {
    if (b.bookingStatus === BookingStatus.Pending) return 0;
    if (nightsBetween(today(tz), b.checkInDate) >= 2) return 0;
    return round2(Math.min(b.priceAtBooking / nightsBetween(b.checkInDate, b.checkOutDate), b.priceAtBooking));
  }

  private async lockOwned(m: EntityManager, user: Principal, id: number, lock = true): Promise<Booking> {
    const qb = m.getRepository(Booking).createQueryBuilder('b').where('b.booking_id = :id', { id });
    if (lock) qb.setLock('pessimistic_write', undefined, ['b']); // only valid inside a transaction
    const b = await qb.getOne();
    if (!b || (!isStaff(user) && !(user.type === 'guest' && b.guestId === user.subjectId)))
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Booking not found.' });
    return b;
  }

  async cancellationQuote(user: Principal, id: number) {
    const b = await this.lockOwned(this.ds.manager, user, id, false);
    const tz = this.cfg.get('hotelTimezone', { infer: true });
    const policy = await this.ds.getRepository(HotelPolicy).findOne({ where: { policyType: 'Cancellation', isActive: true } });
    const policyText = policy?.policyText ?? 'Free cancellation up to 48 hours before check-in. Later cancellations are charged one night.';
    const canCancel = b.bookingStatus === BookingStatus.Pending || b.bookingStatus === BookingStatus.Confirmed;
    if (!canCancel) return { bookingId: id, canCancel: false, cancellationFee: 0, refundAmount: 0, currency: this.currency, policyText: `A ${b.bookingStatus} booking cannot be cancelled. ${policyText}` };
    const { net } = await this.refunds.netPaid(this.ds.manager, id);
    const fee = Math.min(this.feeFor(b, tz), net);
    return { bookingId: id, canCancel, cancellationFee: round2(fee), refundAmount: round2(Math.max(0, net - fee)), currency: this.currency, policyText };
  }

  async cancel(user: Principal, id: number, body: CancelBookingDto) {
    const tz = this.cfg.get('hotelTimezone', { infer: true });
    const refund = await this.ds.transaction(async tx => {
      const b = await this.lockOwned(tx, user, id);
      if (b.bookingStatus !== BookingStatus.Pending && b.bookingStatus !== BookingStatus.Confirmed)
        throw new ConflictException({ code: 'BOOKING_NOT_CANCELLABLE', message: `A ${b.bookingStatus} booking cannot be cancelled.` });
      const { net } = await this.refunds.netPaid(tx, id);
      const fee = Math.min(this.feeFor(b, tz), net);
      const reason = [body.reason.trim(), body.additionalDetails?.trim()].filter(Boolean).join(' — ');
      await tx.getRepository(Booking).update(id, { bookingStatus: BookingStatus.Cancelled, cancellationReason: reason });
      await tx.getRepository(Payment).update({ bookingId: id, status: PaymentStatus.Pending }, { status: PaymentStatus.Failed });
      return (await this.refunds.issue(tx, id, net - fee))[0];
    });
    return { booking: this.dto(await this.load(id)), ...(refund ? { refund: { ...refund, currency: this.currency } } : {}) };
  }

  // ---------- modification ----------
  async modify(user: Principal, id: number, body: ModifyBookingDto) {
    const tz = this.cfg.get('hotelTimezone', { infer: true });
    assertValidStay(body.checkInDate, body.checkOutDate, tz);
    const nights = nightsBetween(body.checkInDate, body.checkOutDate);
    const wasPending = await this.ds.transaction(async tx => {
      const b = await this.lockOwned(tx, user, id);
      if (b.bookingStatus !== BookingStatus.Pending && b.bookingStatus !== BookingStatus.Confirmed)
        throw new ConflictException({ code: 'BOOKING_NOT_MODIFIABLE', message: `A ${b.bookingStatus} booking cannot be modified.` });
      const room = await tx.getRepository(Room).findOne({ where: { roomId: body.roomId ?? b.roomId } });
      if (!room || !room.isActive || room.status === RoomStatus.Maintenance)
        throw new UnprocessableEntityException({ code: 'ROOM_UNAVAILABLE', message: 'This room is not available.' });
      if (body.guestsCount > room.roomType.capacity)
        throw new UnprocessableEntityException({ code: 'CAPACITY_EXCEEDED', message: `This room fits at most ${room.roomType.capacity} guests.` });

      // Re-price. Keep the discount only if its code is still valid for the new dates.
      const subtotal = room.roomType.basePrice * nights;
      let price = subtotal; let discountId: number | null = null;
      if (b.discountId) {
        const code = (await tx.query('SELECT code FROM discount WHERE discount_id=$1', [b.discountId]))[0]?.code as string | undefined;
        const d = code ? await this.discounts.check(code, subtotal, body.checkInDate) : null;
        if (d?.valid) { price = d.finalAmount; discountId = d.discount!.discountId; }
      }
      const { net } = await this.refunds.netPaid(tx, id);
      const pending = b.bookingStatus === BookingStatus.Pending;
      if (!pending && price > net)
        throw new UnprocessableEntityException({ code: 'PRICE_INCREASE_NOT_SUPPORTED', message: 'This change costs more than you paid. Cancel and book again, or ask the front desk.' });

      // The database rejects the UPDATE if the room is taken for the new dates (409 ROOM_UNAVAILABLE).
      await tx.getRepository(Booking).update(id, { roomId: room.roomId, checkInDate: body.checkInDate, checkOutDate: body.checkOutDate, guestsCount: body.guestsCount, priceAtBooking: price, discountId });
      if (pending) await tx.getRepository(Payment).update({ bookingId: id, status: PaymentStatus.Pending }, { status: PaymentStatus.Failed }); // old amount is void
      else if (net > price) await this.refunds.issue(tx, id, net - price);
      return pending;
    });
    const dto = this.dto(await this.load(id));
    if (!wasPending) return { booking: dto, paymentRequired: false };
    // Unpaid booking: open a fresh payment for the new amount.
    const returnUrl = `${this.cfg.get('frontendOrigin', { infer: true })}/booking-details?bookingReference=${encodeURIComponent(dto.bookingReference)}`;
    const pay = await this.payments.create(user, { bookingId: id, method: 'card', returnUrl });
    return { booking: this.dto(await this.load(id)), paymentRequired: true, paymentCheckoutUrl: pay.checkoutUrl };
  }
}
