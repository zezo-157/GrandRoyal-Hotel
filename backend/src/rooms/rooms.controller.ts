import { Controller, Get, Query } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AppConfig } from '../app.config';
import { Public } from '../auth/decorators';
import { Room, RoomType } from '../database/entities';
import { AvailabilityService } from './availability.service';
import { AvailabilityQueryDto } from './rooms.dto';

/** Public catalogue: anyone can browse rooms and prices without an account. */
@Public()
@Controller()
export class RoomsController {
  constructor(
    @InjectRepository(Room) private readonly rooms: Repository<Room>,
    @InjectRepository(RoomType) private readonly roomTypes: Repository<RoomType>,
    private readonly availability: AvailabilityService,
    private readonly cfg: ConfigService<AppConfig, true>,
  ) {}

  @Get('rooms')
  async list() {
    const rooms = await this.rooms.find({ where: { isActive: true }, order: { roomNumber: 'ASC' } });
    return rooms.map(r => ({ ...r, roomType: this.withCurrency(r.roomType) }));
  }

  @Get('rooms/availability')
  async search(@Query() query: AvailabilityQueryDto) {
    const rooms = await this.availability.findAvailable(query);
    return rooms.map(r => ({ ...r, roomType: this.withCurrency(r.roomType) }));
  }

  @Get('room-types')
  async types() {
    const types = await this.roomTypes.find({ order: { basePrice: 'ASC' } });
    return types.map(t => this.withCurrency(t));
  }

  /** The ERD has no currency column, so the API adds one from settings (the contract allows it). */
  private withCurrency<T extends object>(t: T) {
    return { ...t, currency: this.cfg.get('currency', { infer: true }) };
  }
}
