import { Body, Controller, Get, HttpCode, Param, ParseIntPipe, Patch, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Principal } from '../auth/auth.types';
import { CurrentUser, Roles } from '../auth/decorators';
import { Role } from '../database/enums';
import { CreateFeedbackDto, CreateServiceRequestDto, UpdateServiceRequestDto } from './guest-services.dto';
import { GuestServicesService } from './guest-services.service';

/** Guests may create at most this many requests/reviews per minute (tests raise it with WRITE_RATE_LIMIT). */
const WRITE_LIMIT = Number(process.env.WRITE_RATE_LIMIT ?? 10);
const STAFF = [Role.Admin, Role.Receptionist, Role.Housekeeping, Role.Maintenance, Role.Staff];

@Controller()
export class GuestServicesController {
  constructor(private readonly svc: GuestServicesService) {}

  @Roles(Role.Guest) @Throttle({ default: { limit: WRITE_LIMIT, ttl: 60_000 } }) @Post('service-requests') @HttpCode(201)
  create(@CurrentUser() u: Principal, @Body() dto: CreateServiceRequestDto) { return this.svc.create(u, dto); }

  @Roles(Role.Guest) @Get('service-requests/me')
  mine(@CurrentUser() u: Principal) { return this.svc.mine(u); }

  @Roles(...STAFF) @Get('service-requests/assigned-to-me')
  assigned(@CurrentUser() u: Principal) { return this.svc.assignedToMe(u); }

  @Roles(Role.Admin, Role.Receptionist) @Get('admin/service-requests')
  all() { return this.svc.all(); }

  @Roles(...STAFF) @Patch('service-requests/:id')
  update(@CurrentUser() u: Principal, @Param('id', ParseIntPipe) id: number, @Body() dto: UpdateServiceRequestDto) { return this.svc.update(u, id, dto); }

  @Roles(Role.Guest) @Throttle({ default: { limit: WRITE_LIMIT, ttl: 60_000 } }) @Post('feedback') @HttpCode(201)
  feedback(@CurrentUser() u: Principal, @Body() dto: CreateFeedbackDto) { return this.svc.submitFeedback(u, dto); }

  /** Extra (not in the contract): lets the admin screens/reports read reviews. */
  @Roles(Role.Admin, Role.Receptionist) @Get('admin/feedback')
  allFeedback() { return this.svc.allFeedback(); }
}
