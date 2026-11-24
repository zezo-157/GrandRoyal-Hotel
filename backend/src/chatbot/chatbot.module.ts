import { Module } from '@nestjs/common';
import { BookingsModule } from '../bookings/bookings.module';
import { GuestServicesModule } from '../guest-services/guest-services.module';
import { RoomsModule } from '../rooms/rooms.module';
import { ChatbotController } from './chatbot.controller';
import { ChatbotService } from './chatbot.service';
import { ChatbotTools } from './chatbot.tools';
import { LlmClient, OpenAiCompatibleClient } from './llm.client';

@Module({
  imports: [BookingsModule, RoomsModule, GuestServicesModule],
  controllers: [ChatbotController],
  providers: [ChatbotService, ChatbotTools, { provide: LlmClient, useClass: OpenAiCompatibleClient }],
})
export class ChatbotModule {}
