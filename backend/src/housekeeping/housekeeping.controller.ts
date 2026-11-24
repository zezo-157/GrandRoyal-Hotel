import { Body, Controller, Get, HttpCode, Param, ParseIntPipe, Post } from '@nestjs/common';
import { IsBoolean, IsInt, IsString, Min } from 'class-validator';
import { Principal } from '../auth/auth.types';
import { CurrentUser, Roles } from '../auth/decorators';
import { Role } from '../database/enums';
import { HousekeepingService } from './housekeeping.service';

class CreateTaskDto { @IsInt() @Min(1) roomId!: number; @IsInt() @Min(1) staffId!: number; @IsString() scheduledAt!: string; }
class CompleteTaskDto { @IsBoolean() inspectionPassed!: boolean; }

@Controller('housekeeping/tasks')
export class HousekeepingController {
  constructor(private readonly svc: HousekeepingService) {}

  @Roles(Role.Housekeeping, Role.Staff, Role.Admin) @Get('me')
  mine(@CurrentUser() u: Principal) { return this.svc.mine(u); }

  @Roles(Role.Admin, Role.Receptionist) @Post() @HttpCode(201)
  create(@Body() dto: CreateTaskDto) { return this.svc.create(dto); }

  @Roles(Role.Housekeeping, Role.Staff, Role.Admin) @Post(':id/complete') @HttpCode(200)
  complete(@CurrentUser() u: Principal, @Param('id', ParseIntPipe) id: number, @Body() dto: CompleteTaskDto) { return this.svc.complete(u, id, dto.inspectionPassed); }
}
