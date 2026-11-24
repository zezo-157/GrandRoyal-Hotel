import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Room, RoomType } from '../database/entities';
import { AvailabilityService } from './availability.service';
import { RoomsController } from './rooms.controller';

@Module({
  imports: [TypeOrmModule.forFeature([Room, RoomType])],
  controllers: [RoomsController],
  providers: [AvailabilityService],
  exports: [AvailabilityService],
})
export class RoomsModule {}
