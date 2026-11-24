import { Controller, Get, Param, ParseIntPipe } from '@nestjs/common';
import { Principal } from '../auth/auth.types';
import { CurrentUser, Roles } from '../auth/decorators';
import { Role } from '../database/enums';
import { RefundsService } from './refunds.service';

@Controller('refunds')
@Roles(Role.Guest, Role.Admin, Role.Receptionist)
export class RefundsController {
  constructor(private readonly svc: RefundsService) {}
  @Get(':id') get(@CurrentUser() u: Principal, @Param('id', ParseIntPipe) id: number) { return this.svc.get(u, id); }
}
