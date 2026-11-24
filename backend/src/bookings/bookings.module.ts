import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Booking, Guest } from '../database/entities';
import { DiscountsModule } from '../discounts/discounts.module';
import { BookingsController } from './bookings.controller';
import { BookingExpiryService } from './booking-expiry.service';
import { BookingsService } from './bookings.service';

@Module({
  imports: [TypeOrmModule.forFeature([Booking, Guest]), DiscountsModule],
  controllers: [BookingsController],
  providers: [BookingsService, BookingExpiryService],
  exports: [BookingsService],
})
export class BookingsModule {}
