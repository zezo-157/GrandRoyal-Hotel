import { CommonModule } from '@angular/common';
import { AfterViewChecked, Component, ElementRef, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HotelApiService } from '../../core/services/hotel-api.service';

type ChatMessageView = { role: 'assistant' | 'user'; text: string };

const GREETING = 'Welcome to Grand Royal. I am Royal, your personal concierge. How may I assist you today? / أهلاً بك في جراند رويال، أنا رويال مساعدك الشخصي. كيف أخدمك؟';
const SUGGESTIONS = ['Show me your rooms and prices', 'Is a room free this weekend?', 'What is the cancellation policy?', 'ما هي خدمات الفندق؟'];
const STORE = 'royal-chat-id';

@Component({
  selector: 'app-chatbot-widget',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './chatbot-widget.component.html',
  styleUrl: './chatbot-widget.component.css'
})
export class ChatbotWidgetComponent implements AfterViewChecked {
  @ViewChild('scroller') private scroller?: ElementRef<HTMLElement>;
  isOpen = false;
  isSending = false;
  messageText = '';
  conversationId: number | undefined = Number(sessionStorage.getItem(STORE)) || undefined;
  readonly suggestions = SUGGESTIONS;
  messages: ChatMessageView[] = [{ role: 'assistant', text: GREETING }];
  private stick = true;

  constructor(private readonly hotelApi: HotelApiService) {}

  toggle(): void { this.isOpen = !this.isOpen; this.stick = true; }

  newChat(): void {
    this.conversationId = undefined; sessionStorage.removeItem(STORE);
    this.messages = [{ role: 'assistant', text: GREETING }]; this.messageText = '';
  }

  ngAfterViewChecked(): void {
    if (this.stick && this.scroller) { const el = this.scroller.nativeElement; el.scrollTop = el.scrollHeight; }
  }

  suggest(text: string): void { this.messageText = text; this.sendMessage(); }

  sendMessage(): void {
    const text = this.messageText.trim();
    if (!text || this.isSending) return;
    this.messages = [...this.messages, { role: 'user', text }];
    this.messageText = ''; this.isSending = true; this.stick = true;

    this.hotelApi.sendChatMessage({ ...(this.conversationId === undefined ? {} : { conversationId: this.conversationId }), messageText: text }).subscribe({
      next: (response) => {
        this.conversationId = response.data.conversationId;
        sessionStorage.setItem(STORE, String(this.conversationId));
        this.messages = [...this.messages, { role: 'assistant', text: response.data.message.messageText }];
        this.isSending = false;
      },
      error: (e) => {
        this.messages = [...this.messages, { role: 'assistant', text: e?.status === 429
          ? 'You are writing faster than I can answer. Please wait a moment and try again.'
          : 'I am unable to answer at the moment. Please contact our front desk and we will gladly help you. / تعذّر الرد الآن، برجاء التواصل مع الاستقبال.' }];
        this.isSending = false;
      }
    });
  }
}
