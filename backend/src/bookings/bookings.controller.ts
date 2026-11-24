import { Body, Controller, Get, HttpCode, Param, ParseIntPipe, Post } from '@nestjs/common';
import { CurrentUser, Roles } from '../auth/decorators';
import { Principal } from '../auth/auth.types';
import { Role } from '../database/enums';
import { CreateBookingDto } from './bookings.dto';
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

  @Roles(Role.Admin, Role.Receptionist) @Get('admin/bookings')
  all() { return this.svc.all(); }
}
