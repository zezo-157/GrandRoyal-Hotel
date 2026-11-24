import { ConflictException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { AppConfig } from '../app.config';
import { Principal } from '../auth/auth.types';
import { toBookingDto } from '../bookings/booking.mapper';
import { today } from '../common/dates';
import { Booking, CleaningTask, Guest, Invoice, Nationality, Room, Staff } from '../database/entities';
import { BookingStatus, RoomStatus, Role, TaskStatus } from '../database/enums';
import { RefundsService } from '../payments/refunds.service';
import { CheckInDto } from './reception.dto';

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

@Injectable()
export class ReceptionService {
  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly cfg: ConfigService<AppConfig, true>,
    private readonly refunds: RefundsService,
  ) {}

  private get currency() { return this.cfg.get('currency', { infer: true }); }
  private bad(status: 'conflict' | 'unprocessable', code: string, message: string): never {
    throw status === 'conflict' ? new ConflictException({ code, message }) : new UnprocessableEntityException({ code, message });
  }

  private async lock(m: EntityManager, id: number): Promise<Booking> {
    const b = await m.getRepository(Booking).createQueryBuilder('b').setLock('pessimistic_write', undefined, ['b']).where('b.booking_id = :id', { id }).getOne();
    if (!b) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Booking not found.' });
    return b;
  }
  private async full(id: number) {
    const b = await this.ds.getRepository(Booking).findOne({ where: { bookingId: id }, relations: { payments: true }, order: { payments: { paymentId: 'ASC' } } });
    return toBookingDto(b!, this.currency);
  }

  async checkIn(id: number, body: CheckInDto) {
    const tz = this.cfg.get('hotelTimezone', { infer: true });
    await this.ds.transaction(async tx => {
      const b = await this.lock(tx, id);
      if (b.bookingStatus === BookingStatus.Pending) this.bad('conflict', 'PAYMENT_REQUIRED', 'This booking is not paid yet.');
      if (b.bookingStatus !== BookingStatus.Confirmed) this.bad('conflict', 'BOOKING_NOT_CHECKIN_READY', `A ${b.bookingStatus} booking cannot be checked in.`);
      const now = today(tz);
      if (now < b.checkInDate) this.bad('unprocessable', 'CHECKIN_TOO_EARLY', `Check-in opens on ${b.checkInDate}.`);
      if (now >= b.checkOutDate) this.bad('unprocessable', 'STAY_ALREADY_ENDED', 'The stay dates have already passed.');
      if (!(await tx.getRepository(Nationality).exist({ where: { nationalityId: body.nationalityId } })))
        throw new UnprocessableEntityException({ code: 'VALIDATION_ERROR', message: 'Unknown nationality.' });
      const room = await tx.getRepository(Room).createQueryBuilder('r').setLock('pessimistic_write', undefined, ['r']).where('r.room_id = :id', { id: b.roomId }).getOne();
      if (!room!.isActive || room!.status === RoomStatus.Maintenance) this.bad('conflict', 'ROOM_NOT_READY', 'The room is out of service. Move the guest to another room first.');
      if (room!.status === RoomStatus.Occupied) this.bad('conflict', 'ROOM_NOT_READY', 'The room is still occupied.');
      if (room!.status === RoomStatus.Cleaning) this.bad('conflict', 'ROOM_NOT_READY', 'The room is being cleaned.');
      await tx.getRepository(Booking).update(id, { bookingStatus: BookingStatus.CheckedIn, idDocumentReference: body.guestIdDocumentReference.trim() });
      await tx.getRepository(Guest).update(b.guestId, { nationalityId: body.nationalityId });
      await tx.getRepository(Room).update(b.roomId, { status: RoomStatus.Occupied });
    });
    return this.full(id);
  }

  /** Prices include tax: total = what the guest paid; the invoice shows how much of it is tax. */
  private amounts(b: Booking) {
    const rate = this.cfg.get('taxRate', { infer: true });
    const total = round2(b.priceAtBooking);
    const subtotal = round2(total / (1 + rate));
    return { subtotal, taxAmount: round2(total - subtotal), totalAmount: total };
  }

  async preview(id: number) {
    const b = await this.ds.getRepository(Booking).findOne({ where: { bookingId: id }, relations: { payments: true } });
    if (!b) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Booking not found.' });
    if (b.bookingStatus !== BookingStatus.CheckedIn) this.bad('conflict', 'BOOKING_NOT_CHECKED_IN', `Only a checked-in booking can be checked out (this one is ${b.bookingStatus}).`);
    return { booking: toBookingDto(b, this.currency), ...this.amounts(b), currency: this.currency };
  }

  async checkOut(id: number) {
    const invoice = await this.ds.transaction(async tx => {
      const b = await this.lock(tx, id);
      if (b.bookingStatus !== BookingStatus.CheckedIn) this.bad('conflict', 'BOOKING_NOT_CHECKED_IN', `Only a checked-in booking can be checked out (this one is ${b.bookingStatus}).`);
      await tx.getRepository(Booking).update(id, { bookingStatus: BookingStatus.CheckedOut });
      await tx.getRepository(Room).update(b.roomId, { status: RoomStatus.Cleaning });
      const inv = await tx.getRepository(Invoice).save(tx.getRepository(Invoice).create({ bookingId: id, ...this.amounts(b) }));
      await this.autoAssignCleaning(tx, b.roomId);
      return inv;
    });
    return { booking: await this.full(id), invoice: { ...invoice, currency: this.currency } };
  }

  /** The room needs cleaning: give it to the housekeeper with the fewest open tasks (none available = left for the manager). */
  private async autoAssignCleaning(tx: EntityManager, roomId: number) {
    const rows = await tx.query(
      `SELECT s.staff_id FROM staff s
       LEFT JOIN cleaning_task t ON t.staff_id = s.staff_id AND t.status <> 'Completed'
       WHERE s.role = $1 AND s.employment_status = 'Active'
       GROUP BY s.staff_id ORDER BY COUNT(t.task_id), s.staff_id LIMIT 1`, [Role.Housekeeping]);
    if (!rows.length) return;
    await tx.getRepository(CleaningTask).save(tx.getRepository(CleaningTask).create({ roomId, staffId: rows[0].staff_id, scheduledAt: new Date(), completedAt: null, status: TaskStatus.Pending }));
  }

  // ---------- invoices ----------
  private view(i: Invoice) { return { ...i, currency: this.currency }; }

  async invoiceByBooking(user: Principal, bookingId: number) {
    const inv = await this.ds.getRepository(Invoice).findOne({ where: { bookingId }, relations: { booking: true } });
    const staff = user.role === Role.Admin || user.role === Role.Receptionist;
    if (!inv || (!staff && !(user.type === 'guest' && inv.booking.guestId === user.subjectId)))
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Invoice not found.' });
    return this.view(inv);
  }

  async allInvoices() {
    return (await this.ds.getRepository(Invoice).find({ relations: { booking: true }, order: { invoiceId: 'DESC' }, take: 500 })).map(i => this.view(i));
  }
}
