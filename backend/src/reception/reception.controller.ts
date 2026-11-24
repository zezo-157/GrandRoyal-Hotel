import { Body, Controller, Get, HttpCode, Param, ParseIntPipe, Post } from '@nestjs/common';
import { Principal } from '../auth/auth.types';
import { CurrentUser, Roles } from '../auth/decorators';
import { Role } from '../database/enums';
import { CheckInDto } from './reception.dto';
import { ReceptionService } from './reception.service';

@Controller()
export class ReceptionController {
  constructor(private readonly svc: ReceptionService) {}

  @Roles(Role.Receptionist, Role.Admin) @Post('reception/bookings/:id/check-in') @HttpCode(200)
  checkIn(@Param('id', ParseIntPipe) id: number, @Body() dto: CheckInDto) { return this.svc.checkIn(id, dto); }

  @Roles(Role.Receptionist, Role.Admin) @Get('reception/bookings/:id/checkout-preview')
  preview(@Param('id', ParseIntPipe) id: number) { return this.svc.preview(id); }

  @Roles(Role.Receptionist, Role.Admin) @Post('reception/bookings/:id/check-out') @HttpCode(200)
  checkOut(@Param('id', ParseIntPipe) id: number) { return this.svc.checkOut(id); }

  @Roles(Role.Guest, Role.Receptionist, Role.Admin) @Get('invoices/by-booking/:bookingId')
  invoice(@CurrentUser() u: Principal, @Param('bookingId', ParseIntPipe) id: number) { return this.svc.invoiceByBooking(u, id); }

  @Roles(Role.Receptionist, Role.Admin) @Get('admin/invoices')
  all() { return this.svc.allInvoices(); }
}
