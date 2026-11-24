import { Body, Controller, Get, HttpCode, Post, Req, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Throttle } from '@nestjs/throttler';
import { Request, Response, CookieOptions } from 'express';
import { AppConfig } from '../app.config';
import { ChangePasswordDto, ForgotPasswordDto, ResetPasswordDto, LoginDto, RegisterDto } from './auth.dto';
import { AuthService, SessionWithRefresh } from './auth.service';
import { Principal } from './auth.types';
import { CurrentUser, Public } from './decorators';

const COOKIE_NAME = 'grh_refresh';
/** Brute-force protection: attempts per minute per IP on the sensitive routes. */
const STRICT = { default: { limit: Number(process.env.AUTH_RATE_LIMIT ?? 10), ttl: 60_000 } };

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService, private readonly cfg: ConfigService<AppConfig, true>) {}

  @Public() @Throttle(STRICT) @Post('register') @HttpCode(201)
  async register(@Body() dto: RegisterDto, @Res({ passthrough: true }) res: Response) {
    return this.reply(res, await this.auth.register(dto));
  }

  @Public() @Throttle(STRICT) @Post('login') @HttpCode(200)
  async login(@Body() dto: LoginDto, @Res({ passthrough: true }) res: Response) {
    return this.reply(res, await this.auth.login(dto));
  }

  @Public() @Post('refresh') @HttpCode(200)
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    try {
      return this.reply(res, await this.auth.refresh(req.cookies?.[COOKIE_NAME]));
    } catch (e) { res.clearCookie(COOKIE_NAME, this.cookieOptions()); throw e; }
  }

  @Public() @Post('logout') @HttpCode(204)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    await this.auth.logout(req.cookies?.[COOKIE_NAME]);
    res.clearCookie(COOKIE_NAME, this.cookieOptions());
  }

  @Public() @Throttle(STRICT) @Post('reset-password') @HttpCode(204)
  async resetPassword(@Body() dto: ResetPasswordDto): Promise<void> {
    await this.auth.resetPassword(dto);
  }

  @Public() @Throttle(STRICT) @Post('forgot-password') @HttpCode(202)
  async forgotPassword(@Body() dto: ForgotPasswordDto): Promise<void> {
    await this.auth.forgotPassword(dto);
  }

  /** Extra (not in the contract). The browser keeps working (new refresh cookie is not issued); other devices are logged out. */
  @Throttle(STRICT) @Post('change-password') @HttpCode(204)
  async changePassword(@CurrentUser() user: Principal, @Body() dto: ChangePasswordDto, @Res({ passthrough: true }) res: Response): Promise<void> {
    await this.auth.changePassword(user, dto);
    res.clearCookie(COOKIE_NAME, this.cookieOptions()); // this device must log in again too (its refresh token was revoked)
  }

  /** Extra (not in the contract): who am I? Handy for debugging and future pages. */
  @Get('me')
  me(@CurrentUser() user: Principal) { return this.auth.currentUser(user); }

  private reply(res: Response, { session, refresh }: SessionWithRefresh): typeof session {
    res.cookie(COOKIE_NAME, refresh.raw, { ...this.cookieOptions(), maxAge: refresh.maxAgeMs });
    return session;
  }

  /** HttpOnly = JavaScript cannot read it. Path limits it to /api/auth so it is not sent with every request. */
  private cookieOptions(): CookieOptions {
    return { httpOnly: true, secure: this.cfg.get('cookieSecure', { infer: true }), sameSite: 'lax', path: '/api/auth' };
  }
}
