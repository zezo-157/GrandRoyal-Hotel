import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { IS_PUBLIC } from './decorators';
import { TokenService } from './token.service';

/** Runs on EVERY route. Routes are private unless marked @Public(). */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, private readonly tokens: TokenService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [ctx.getHandler(), ctx.getClass()]);
    const req = ctx.switchToHttp().getRequest<Request & { user?: unknown }>();
    const header = req.headers.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;

    if (token) {
      const principal = await this.tokens.verifyAccess(token);
      if (principal) { req.user = principal; return true; }
      if (!isPublic) throw new UnauthorizedException('Your session has expired. Please sign in again.');
      return true;
    }
    if (isPublic) return true;
    throw new UnauthorizedException('Please sign in to continue.');
  }
}
