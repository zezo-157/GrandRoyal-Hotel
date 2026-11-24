import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { Principal } from '../auth/auth.types';
import { CurrentUser, Roles } from '../auth/decorators';
import { Role } from '../database/enums';
import { AdminCatalogService } from './admin-catalog.service';
import { AdminStaffService } from './admin-staff.service';
import { CreateRoomDto, CreateStaffDto, PolicyDto, PriceDto, ReportQueryDto, UpdatePolicyDto, UpdateRoomDto, UpdateStaffDto } from './admin.dto';
import { ReportsService } from './reports.service';

@Controller('admin')
export class AdminController {
  constructor(private readonly catalog: AdminCatalogService, private readonly staff: AdminStaffService, private readonly reports: ReportsService) {}

  // rooms
  @Roles(Role.Admin) @Get('rooms') rooms() { return this.catalog.listRooms(); }
  @Roles(Role.Admin) @Post('rooms') @HttpCode(201) createRoom(@Body() dto: CreateRoomDto) { return this.catalog.createRoom(dto); }
  @Roles(Role.Admin) @Patch('rooms/:id') updateRoom(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateRoomDto) { return this.catalog.updateRoom(id, dto); }
  @Roles(Role.Admin) @Delete('rooms/:id') @HttpCode(204) deactivate(@Param('id', ParseIntPipe) id: number) { return this.catalog.deactivateRoom(id); }
  @Roles(Role.Admin) @Patch('room-types/:id/price') price(@Param('id', ParseIntPipe) id: number, @Body() dto: PriceDto) { return this.catalog.setPrice(id, dto.basePrice); }

  // policies
  @Roles(Role.Admin) @Get('policies') policies() { return this.catalog.listPolicies(); }
  @Roles(Role.Admin) @Post('policies') @HttpCode(201) createPolicy(@Body() dto: PolicyDto) { return this.catalog.createPolicy(dto); }
  @Roles(Role.Admin) @Patch('policies/:id') updatePolicy(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdatePolicyDto) { return this.catalog.updatePolicy(id, dto); }

  // staff (the list is also needed by reception/maintenance screens to pick an assignee)
  @Roles(Role.Admin, Role.Receptionist, Role.Maintenance) @Get('staff') staffList() { return this.staff.list(); }
  @Roles(Role.Admin) @Post('staff') @HttpCode(201) createStaff(@Body() dto: CreateStaffDto) { return this.staff.create(dto); }
  @Roles(Role.Admin) @Patch('staff/:id') updateStaff(@CurrentUser() u: Principal, @Param('id', ParseIntPipe) id: number, @Body() dto: UpdateStaffDto) { return this.staff.update(u, id, dto); }
  /** Extra (not in the contract): there is no email service yet, so the admin hands over a new temporary password. */
  @Roles(Role.Admin) @Post('staff/:id/reset-password') @HttpCode(200) reset(@Param('id', ParseIntPipe) id: number) { return this.staff.resetPassword(id); }

  // reports + inbox
  @Roles(Role.Admin) @Get('reports') report(@Query() q: ReportQueryDto) { return this.reports.build(q); }
  /** Extra (not in the contract): the messages sent from the public Contact page. */
  @Roles(Role.Admin, Role.Receptionist) @Get('contact-messages') messages() { return this.catalog.contactMessages(); }
}
