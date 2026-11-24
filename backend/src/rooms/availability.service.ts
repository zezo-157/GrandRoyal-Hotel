import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AppConfig } from '../app.config';
import { assertValidStay } from '../common/dates';
import { Room } from '../database/entities';
import { RoomStatus } from '../database/enums';

/**
 * Which rooms can be booked for a stay? Used by the search page now and by booking later.
 * A room is bookable if: it is active, not out of service, big enough, and has no overlapping ACTIVE booking.
 * (A room that is "Occupied" tonight is still bookable next week, so room.status is NOT used except Maintenance.)
 */
@Injectable()
export class AvailabilityService {
  constructor(
    @InjectRepository(Room) private readonly rooms: Repository<Room>,
    private readonly cfg: ConfigService<AppConfig, true>,
  ) {}

  async findAvailable(params: { checkInDate: string; checkOutDate: string; guestsCount: number; roomTypeId?: number }): Promise<Room[]> {
    assertValidStay(params.checkInDate, params.checkOutDate, this.cfg.get('hotelTimezone', { infer: true }));
    const qb = this.rooms.createQueryBuilder('room')
      .innerJoinAndSelect('room.roomType', 'roomType')
      .where('room.isActive = true')
      .andWhere('room.status <> :maintenance', { maintenance: RoomStatus.Maintenance })
      .andWhere('roomType.capacity >= :guests', { guests: params.guestsCount })
      .andWhere(`NOT EXISTS (
        SELECT 1 FROM booking b
        WHERE b.room_id = room.room_id
          AND b.booking_status IN ('Pending','Confirmed','CheckedIn')
          AND b.check_in_date < :checkOut AND b.check_out_date > :checkIn)`, { checkIn: params.checkInDate, checkOut: params.checkOutDate });
    if (params.roomTypeId) qb.andWhere('room.roomTypeId = :typeId', { typeId: params.roomTypeId });
    return qb.orderBy('roomType.basePrice', 'ASC').addOrderBy('room.roomNumber', 'ASC').getMany();
  }
}
