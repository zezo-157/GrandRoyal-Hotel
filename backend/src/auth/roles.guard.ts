import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '../database/enums';
import { Principal } from './auth.types';
import { ROLES } from './decorators';

/** If a route has @Roles(...), the logged-in user's role must be one of them. */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    const allowed = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES, [ctx.getHandler(), ctx.getClass()]);
    if (!allowed?.length) return true;
    const user = ctx.switchToHttp().getRequest<{ user?: Principal }>().user;
    if (user && allowed.includes(user.role)) return true;
    throw new ForbiddenException('You do not have permission to do this.');
  }
}
