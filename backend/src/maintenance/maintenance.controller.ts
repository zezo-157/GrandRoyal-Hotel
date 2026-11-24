import { Body, Controller, Get, HttpCode, Param, ParseIntPipe, Patch, Post } from '@nestjs/common';
import { IsIn, IsInt, IsOptional, IsString, MaxLength, Min, MinLength, ValidateIf } from 'class-validator';
import { Principal } from '../auth/auth.types';
import { CurrentUser, Roles } from '../auth/decorators';
import { IssueStatus, Role } from '../database/enums';
import { MaintenanceService, PRIORITIES } from './maintenance.service';

const STAFF = [Role.Admin, Role.Receptionist, Role.Housekeeping, Role.Maintenance, Role.Staff];

class ReportIssueDto {
  @IsInt() @Min(1) roomId!: number;
  @IsString() @MinLength(3) @MaxLength(2000) description!: string;
  @IsIn(PRIORITIES as unknown as string[]) priority!: string;
  @IsOptional() @IsInt() @Min(1) assignedStaffId?: number;
}
class UpdateIssueDto {
  @IsIn(Object.values(IssueStatus)) status!: IssueStatus;
  @IsOptional() @IsIn(PRIORITIES as unknown as string[]) priority?: string;
  /** null = unassign */
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsInt() @Min(1) assignedStaffId?: number | null;
}

@Controller()
export class MaintenanceController {
  constructor(private readonly svc: MaintenanceService) {}

  @Roles(...STAFF) @Post('maintenance/issues') @HttpCode(201)
  report(@CurrentUser() u: Principal, @Body() dto: ReportIssueDto) { return this.svc.report(u, dto); }

  @Roles(...STAFF) @Get('maintenance/issues/me')
  mine(@CurrentUser() u: Principal) { return this.svc.mine(u); }

  @Roles(Role.Admin, Role.Maintenance) @Get('admin/maintenance/issues')
  all() { return this.svc.all(); }

  @Roles(Role.Admin, Role.Maintenance, Role.Staff, Role.Housekeeping) @Patch('maintenance/issues/:id')
  update(@CurrentUser() u: Principal, @Param('id', ParseIntPipe) id: number, @Body() dto: UpdateIssueDto) { return this.svc.update(u, id, dto); }
}
