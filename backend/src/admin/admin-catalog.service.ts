import { BadRequestException, ConflictException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { AppConfig } from '../app.config';
import { today } from '../common/dates';
import { ContactMessage, HotelPolicy, Room, RoomType } from '../database/entities';
import { RoomStatus } from '../database/enums';
import { CreateRoomDto, PolicyDto, UpdatePolicyDto, UpdateRoomDto } from './admin.dto';

const LIVE = `('Pending','Confirmed','CheckedIn')`;

@Injectable()
export class AdminCatalogService {
  constructor(@InjectDataSource() private readonly ds: DataSource, private readonly cfg: ConfigService<AppConfig, true>) {}
  private conflict(code: string, message: string): never { throw new ConflictException({ code, message }); }

  // ---------- rooms ----------
  listRooms() { return this.ds.getRepository(Room).find({ order: { roomNumber: 'ASC' } }); }

  private async assertType(id: number) {
    if (!(await this.ds.getRepository(RoomType).exist({ where: { roomTypeId: id } }))) throw new UnprocessableEntityException({ code: 'VALIDATION_ERROR', message: 'Unknown room type.' });
  }

  async createRoom(dto: CreateRoomDto) {
    await this.assertType(dto.roomTypeId);
    if (dto.status === RoomStatus.Occupied) this.conflict('ROOM_STATUS_INVALID', 'A new room cannot start as Occupied (check-in does that).');
    if (await this.ds.getRepository(Room).exist({ where: { roomNumber: dto.roomNumber } })) this.conflict('ROOM_NUMBER_EXISTS', 'A room with this number already exists.');
    const repo = this.ds.getRepository(Room);
    const saved = await repo.save(repo.create({ ...dto, isActive: true }));
    return repo.findOneOrFail({ where: { roomId: saved.roomId } });
  }

  async updateRoom(id: number, dto: UpdateRoomDto) {
    await this.ds.transaction(async tx => {
      const room = await tx.getRepository(Room).createQueryBuilder('r').setLock('pessimistic_write', undefined, ['r']).where('r.room_id = :id', { id }).getOne();
      if (!room) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Room not found.' });
      const live = Number((await tx.query(`SELECT COUNT(*) c FROM booking WHERE room_id=$1 AND booking_status IN ${LIVE} AND check_out_date >= $2`, [id, today(this.cfg.get('hotelTimezone', { infer: true }))]))[0].c);
      const guestInside = Number((await tx.query(`SELECT COUNT(*) c FROM booking WHERE room_id=$1 AND booking_status='CheckedIn'`, [id]))[0].c) > 0;
      if (dto.roomNumber && dto.roomNumber !== room.roomNumber && await tx.getRepository(Room).exist({ where: { roomNumber: dto.roomNumber } })) this.conflict('ROOM_NUMBER_EXISTS', 'A room with this number already exists.');
      if (dto.roomTypeId && dto.roomTypeId !== room.roomTypeId) {
        await this.assertType(dto.roomTypeId);
        if (live) this.conflict('ROOM_HAS_BOOKINGS', 'This room has current or upcoming bookings; its type cannot change.');
      }
      if (dto.status && dto.status !== room.status) {
        if (dto.status === RoomStatus.Occupied && !guestInside) this.conflict('ROOM_STATUS_INVALID', 'Only check-in can mark a room Occupied.');
        if (room.status === RoomStatus.Occupied && guestInside) this.conflict('ROOM_STATUS_INVALID', 'A guest is checked in; check them out first.');
      }
      if (dto.isActive === false && live) this.conflict('ROOM_HAS_BOOKINGS', 'This room has current or upcoming bookings. Cancel or move them first.');
      const { roomType: _t, ...patch } = dto as UpdateRoomDto & { roomType?: unknown };
      if (Object.keys(patch).length) await tx.getRepository(Room).update(id, patch);
    });
    return this.ds.getRepository(Room).findOneOrFail({ where: { roomId: id } });
  }

  /** "Delete" = deactivate (history keeps pointing at the room). */
  async deactivateRoom(id: number): Promise<void> {
    const room = await this.ds.getRepository(Room).findOne({ where: { roomId: id } });
    if (!room) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Room not found.' });
    if (!room.isActive) return;
    await this.updateRoom(id, { isActive: false });
  }

  // ---------- price ----------
  async setPrice(roomTypeId: number, basePrice: number) {
    const repo = this.ds.getRepository(RoomType);
    const t = await repo.findOne({ where: { roomTypeId } });
    if (!t) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Room type not found.' });
    await repo.update(roomTypeId, { basePrice }); // existing bookings keep the price they were booked at
    return { ...(await repo.findOneOrFail({ where: { roomTypeId } })), currency: this.cfg.get('currency', { infer: true }) };
  }

  // ---------- policies ----------
  listPolicies() { return this.ds.getRepository(HotelPolicy).find({ order: { policyId: 'ASC' } }); }
  createPolicy(dto: PolicyDto) { const r = this.ds.getRepository(HotelPolicy); return r.save(r.create(dto)); }
  async updatePolicy(id: number, dto: UpdatePolicyDto) {
    const r = this.ds.getRepository(HotelPolicy);
    if (!(await r.exist({ where: { policyId: id } }))) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Policy not found.' });
    if (Object.keys(dto).length) await r.update(id, dto);
    return r.findOneOrFail({ where: { policyId: id } });
  }

  // ---------- contact messages ----------
  contactMessages() { return this.ds.getRepository(ContactMessage).find({ order: { messageId: 'DESC' }, take: 500 }); }
}
