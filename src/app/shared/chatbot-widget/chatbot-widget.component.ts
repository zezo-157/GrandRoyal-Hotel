import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HotelApiService } from '../../core/services/hotel-api.service';

type ChatMessageView = {
  role: 'assistant' | 'user';
  text: string;
};

@Component({
  selector: 'app-chatbot-widget',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './chatbot-widget.component.html',
  styleUrl: './chatbot-widget.component.css'
})
export class ChatbotWidgetComponent {
  isOpen = false;
  isSending = false;
  messageText = '';
  conversationId: number | undefined;
  messages: ChatMessageView[] = [
    {
      role: 'assistant',
      text: 'Welcome to Grand Royal Hotel. Ask me about hotel services, rooms, bookings, or policies.'
    }
  ];

  constructor(private readonly hotelApi: HotelApiService) {}

  toggle(): void {
    this.isOpen = !this.isOpen;
  }

  sendMessage(): void {
    const text = this.messageText.trim();
    if (!text || this.isSending) return;

    this.messages = [...this.messages, { role: 'user', text }];
    this.messageText = '';
    this.isSending = true;

    this.hotelApi.sendChatMessage({
      ...(this.conversationId === undefined ? {} : { conversationId: this.conversationId }),
      messageText: text
    }).subscribe({
      next: (response) => {
        this.conversationId = response.data.conversationId;
        this.messages = [...this.messages, {
          role: 'assistant',
          text: response.data.message.messageText
        }];
        this.isSending = false;
      },
      error: () => {
        this.messages = [...this.messages, {
          role: 'assistant',
          text: 'The live chat service is not connected yet. For current availability, bookings, or policy details, please contact the hotel team.'
        }];
        this.isSending = false;
      }
    });
  }
}
