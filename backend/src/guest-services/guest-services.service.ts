import { ConflictException, ForbiddenException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { Principal } from '../auth/auth.types';
import { idFromReference } from '../bookings/booking.mapper';
import { Booking, Feedback, ServiceRequest, Staff } from '../database/entities';
import { BookingStatus, RequestStatus, Role } from '../database/enums';
import { CreateFeedbackDto, CreateServiceRequestDto, UpdateServiceRequestDto } from './guest-services.dto';

const MAX_OPEN_PER_BOOKING = 10;
const TERMINAL = [RequestStatus.Completed, RequestStatus.Cancelled];
const ASSIGNABLE = [Role.Housekeeping, Role.Maintenance, Role.Staff, Role.Receptionist] as string[];

@Injectable()
export class GuestServicesService {
  constructor(@InjectDataSource() private readonly ds: DataSource) {}

  /** The guest's own booking by its reference (GR-00042 / 42), or null. */
  private async ownBooking(user: Principal, ref: string): Promise<Booking | null> {
    const id = idFromReference(ref);
    if (id === null) return null;
    const b = await this.ds.getRepository(Booking).findOne({ where: { bookingId: id } });
    return b && b.guestId === user.subjectId ? b : null;
  }

  /** Requests + the room of their booking, in the shape the screens expect. */
  private async decorate(rows: ServiceRequest[]) {
    if (!rows.length) return [];
    const info: { booking_id: number; room_id: number; room_number: string }[] = await this.ds.query(
      'SELECT b.booking_id, r.room_id, r.room_number FROM booking b JOIN room r USING (room_id) WHERE b.booking_id = ANY($1)', [[...new Set(rows.map(r => r.bookingId))]]);
    const m = new Map(info.map(i => [i.booking_id, i]));
    return rows.map(r => ({ ...r, room: m.has(r.bookingId) ? { roomId: m.get(r.bookingId)!.room_id, roomNumber: m.get(r.bookingId)!.room_number } : undefined }));
  }
  private repo() { return this.ds.getRepository(ServiceRequest); }

  // ---------- service requests ----------
  async create(user: Principal, dto: CreateServiceRequestDto) {
    const b = await this.ownBooking(user, dto.bookingReference);
    if (!b) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Booking not found.' });
    if (b.bookingStatus !== BookingStatus.Confirmed && b.bookingStatus !== BookingStatus.CheckedIn)
      throw new UnprocessableEntityException({ code: 'BOOKING_NOT_ACTIVE', message: 'Services can be requested for a confirmed or current stay only.' });
    const open = await this.repo().count({ where: [{ bookingId: b.bookingId, status: RequestStatus.Pending }, { bookingId: b.bookingId, status: RequestStatus.Assigned }, { bookingId: b.bookingId, status: RequestStatus.InProgress }] });
    if (open >= MAX_OPEN_PER_BOOKING) throw new ConflictException({ code: 'TOO_MANY_OPEN_REQUESTS', message: 'Please wait until your current requests are completed.' });
    const saved = await this.repo().save(this.repo().create({ bookingId: b.bookingId, guestId: user.subjectId, requestType: dto.requestType, description: dto.description.trim(), status: RequestStatus.Pending, assignedStaffId: null }));
    return (await this.decorate([(await this.repo().findOne({ where: { requestId: saved.requestId } }))!]))[0];
  }

  async mine(user: Principal) { return this.decorate(await this.repo().find({ where: { guestId: user.subjectId }, order: { requestId: 'DESC' }, take: 200 })); }
  async assignedToMe(user: Principal) { return this.decorate(await this.repo().find({ where: { assignedStaffId: user.subjectId }, order: { requestId: 'DESC' }, take: 200 })); }
  async all() { return this.decorate(await this.repo().find({ order: { requestId: 'DESC' }, take: 500 })); }

  async update(user: Principal, id: number, dto: UpdateServiceRequestDto) {
    const manager = user.role === Role.Admin || user.role === Role.Receptionist;
    await this.ds.transaction(async tx => {
      const r = await tx.getRepository(ServiceRequest).createQueryBuilder('r').setLock('pessimistic_write', undefined, ['r']).where('r.request_id = :id', { id }).getOne();
      if (!r || (!manager && r.assignedStaffId !== user.subjectId)) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Request not found.' });
      if (TERMINAL.includes(r.status)) throw new ConflictException({ code: 'REQUEST_CLOSED', message: `A ${r.status} request cannot be changed.` });
      if (!manager && dto.status === RequestStatus.Cancelled) throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Only reception can cancel a request.' });
      const reassign = dto.assignedStaffId !== undefined && dto.assignedStaffId !== r.assignedStaffId;
      if (reassign && !manager) throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Only reception can change the assignment.' });
      const assignee = dto.assignedStaffId === undefined ? r.assignedStaffId : dto.assignedStaffId;
      if (reassign && assignee) {
        const s = await tx.getRepository(Staff).findOne({ where: { staffId: assignee } });
        if (!s || s.employmentStatus !== 'Active' || !ASSIGNABLE.includes(s.role))
          throw new UnprocessableEntityException({ code: 'INVALID_STAFF', message: 'Choose an active staff member.' });
      }
      let status = dto.status;
      if (status === RequestStatus.Assigned && !assignee) throw new UnprocessableEntityException({ code: 'VALIDATION_ERROR', message: 'Assign a staff member before using the Assigned status.' });
      if (status === RequestStatus.Pending && assignee) status = RequestStatus.Assigned;          // assigned work is never "Pending"
      await tx.getRepository(ServiceRequest).update(id, { status, assignedStaffId: assignee });
    });
    return (await this.decorate([(await this.repo().findOne({ where: { requestId: id } }))!]))[0];
  }

  // ---------- feedback ----------
  async submitFeedback(user: Principal, dto: CreateFeedbackDto) {
    const b = await this.ownBooking(user, dto.bookingReference);
    // Same answer for "not yours" and "not eligible" (the contract says 403) so booking numbers cannot be probed.
    if (!b || b.bookingStatus !== BookingStatus.CheckedOut)
      throw new ForbiddenException({ code: 'FEEDBACK_NOT_ELIGIBLE', message: 'Feedback can be left for your own completed stays only.' });
    const repo = this.ds.getRepository(Feedback);
    if (await repo.exist({ where: { bookingId: b.bookingId } }))
      throw new ConflictException({ code: 'FEEDBACK_ALREADY_SUBMITTED', message: 'You already reviewed this stay.' });
    // The unique index also protects against a double-click race (23505 -> 409).
    return repo.save(repo.create({ guestId: user.subjectId, bookingId: b.bookingId, rating: dto.rating, comments: dto.comments.trim() }));
  }

  async allFeedback() { return this.ds.getRepository(Feedback).find({ order: { feedbackId: 'DESC' }, take: 500 }); }
}
