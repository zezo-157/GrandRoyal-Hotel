import { Body, Controller, Get, HttpCode, Param, ParseIntPipe, Patch, Post } from '@nestjs/common';
import { CurrentUser, Roles } from '../auth/decorators';
import { Principal } from '../auth/auth.types';
import { Role } from '../database/enums';
import { CancelBookingDto, CreateBookingDto, ModifyBookingDto } from './bookings.dto';
import { BookingsService } from './bookings.service';

@Controller()
export class BookingsController {
  constructor(private readonly svc: BookingsService) {}

  @Roles(Role.Guest, Role.Admin, Role.Receptionist)
  @Post('bookings') @HttpCode(201)
  create(@CurrentUser() u: Principal, @Body() dto: CreateBookingDto) { return this.svc.create(u, dto); }

  @Roles(Role.Guest) @Get('bookings/me')
  mine(@CurrentUser() u: Principal) { return this.svc.mine(u); }

  // Declared before ":id" so "by-reference" is not mistaken for an id.
  @Get('bookings/by-reference/:ref')
  byRef(@CurrentUser() u: Principal, @Param('ref') ref: string) { return this.svc.getByReference(u, ref); }

  @Get('bookings/:id')
  one(@CurrentUser() u: Principal, @Param('id', ParseIntPipe) id: number) { return this.svc.getVisible(u, id); }

  @Roles(Role.Guest, Role.Admin, Role.Receptionist) @Patch('bookings/:id')
  modify(@CurrentUser() u: Principal, @Param('id', ParseIntPipe) id: number, @Body() dto: ModifyBookingDto) { return this.svc.modify(u, id, dto); }

  @Roles(Role.Guest, Role.Admin, Role.Receptionist) @Get('bookings/:id/cancellation-quote')
  quote(@CurrentUser() u: Principal, @Param('id', ParseIntPipe) id: number) { return this.svc.cancellationQuote(u, id); }

  @Roles(Role.Guest, Role.Admin, Role.Receptionist) @Post('bookings/:id/cancel') @HttpCode(200)
  cancel(@CurrentUser() u: Principal, @Param('id', ParseIntPipe) id: number, @Body() dto: CancelBookingDto) { return this.svc.cancel(u, id, dto); }

  @Roles(Role.Admin, Role.Receptionist) @Get('admin/bookings')
  all() { return this.svc.all(); }
}
