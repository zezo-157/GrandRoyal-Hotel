import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Throttle } from '@nestjs/throttler';
import { Repository } from 'typeorm';
import { Public } from '../auth/decorators';
import { ContactMessage } from '../database/entities';
import { ContactMessageDto } from './contact.dto';

@Controller('contact')
export class ContactController {
  constructor(@InjectRepository(ContactMessage) private readonly messages: Repository<ContactMessage>) {}

  /** Saved for the hotel team to read. 5 messages per minute per IP stops spam. */
  @Public() @Throttle({ default: { limit: 5, ttl: 60_000 } }) @Post('messages') @HttpCode(202)
  async send(@Body() dto: ContactMessageDto): Promise<void> {
    await this.messages.insert({ fullName: dto.fullName, email: dto.email, phone: dto.phone ?? null, subject: dto.subject, message: dto.message });
  }
}
