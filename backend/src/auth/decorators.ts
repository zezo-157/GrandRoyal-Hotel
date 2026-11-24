import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import { Role } from '../database/enums';
import { Principal } from './auth.types';

export const IS_PUBLIC = 'isPublic';
export const ROLES = 'roles';

/** No login required. (If a valid token IS sent, the user is still recognised.) */
export const Public = () => SetMetadata(IS_PUBLIC, true);
/** Only these roles may call the route. Example: @Roles(Role.Admin, Role.Receptionist) */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES, roles);
/** Inject the logged-in user into a controller method: me(@CurrentUser() user: Principal) */
export const CurrentUser = createParamDecorator((_data: unknown, ctx: ExecutionContext): Principal =>
  ctx.switchToHttp().getRequest().user);
