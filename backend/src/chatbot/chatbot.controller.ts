import { Body, Controller, HttpCode, Post, Req, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { Request, Response } from 'express';
import { Principal } from '../auth/auth.types';
import { Public } from '../auth/decorators';
import { ChatbotService } from './chatbot.service';

const CHAT_LIMIT = Number(process.env.CHAT_RATE_LIMIT ?? 20);
const COOKIE = 'grh_chat';

export class ChatMessageDto {
  @IsOptional() @IsInt() @Min(1) @Max(2_000_000_000) conversationId?: number;
  @IsString() @MaxLength(1000) messageText!: string;
}

@Controller('chatbot')
export class ChatbotController {
  constructor(private readonly svc: ChatbotService) {}

  /** Open to visitors (Royal can answer about rooms and policies); guests who are signed in also get their own bookings. */
  @Public() @Throttle({ default: { limit: CHAT_LIMIT, ttl: 60_000 } })
  @Post('messages') @HttpCode(200)
  async message(@Req() req: Request & { user?: Principal }, @Res({ passthrough: true }) res: Response, @Body() dto: ChatMessageDto) {
    const { key, newSecret } = this.svc.ownerKey(req.user, req.cookies?.[COOKIE]);
    if (newSecret) res.cookie(COOKIE, newSecret, { httpOnly: true, sameSite: 'lax', secure: process.env.COOKIE_SECURE === 'true', path: '/api/chatbot', maxAge: 7 * 86_400_000 });
    return this.svc.handle(req.user, key, dto);
  }
}
