import { Body, Controller, HttpCode, Param, ParseIntPipe, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { IsIn, IsInt, IsString, MaxLength, Min } from 'class-validator';
import { Principal } from '../auth/auth.types';
import { CurrentUser, Roles } from '../auth/decorators';
import { Role } from '../database/enums';
import { METHODS, PaymentsService } from './payments.service';

class CreatePaymentDto {
  @IsInt() @Min(1) bookingId!: number;
  @IsIn(METHODS as unknown as string[]) method!: string;
  @IsString() @MaxLength(500) returnUrl!: string;
}

@Controller('payments')
@Roles(Role.Guest, Role.Admin, Role.Receptionist)
export class PaymentsController {
  constructor(private readonly svc: PaymentsService) {}

  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post() @HttpCode(201)
  create(@CurrentUser() u: Principal, @Body() dto: CreatePaymentDto) { return this.svc.create(u, dto); }

  @Post(':id/verify') @HttpCode(200)
  verify(@CurrentUser() u: Principal, @Param('id', ParseIntPipe) id: number) { return this.svc.verify(u, id); }
}
