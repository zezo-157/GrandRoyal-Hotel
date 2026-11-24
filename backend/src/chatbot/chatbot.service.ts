import { BadRequestException, ForbiddenException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { createHash, randomBytes } from 'node:crypto';
import { DataSource } from 'typeorm';
import { AppConfig } from '../app.config';
import { Principal } from '../auth/auth.types';
import { today } from '../common/dates';
import { ChatbotConversation, ChatbotMessage } from '../database/entities';
import { TOOLS, ChatbotTools } from './chatbot.tools';
import { LlmClient, LlmMessage } from './llm.client';
import { royalPrompt } from './persona';

const MAX_ROUNDS = 4;          // tool-call rounds per message
const HISTORY = 20;            // messages sent to the model
const MAX_PER_CONVERSATION = 300;
const sha = (v: string) => createHash('sha256').update(v).digest('hex');

export const FALLBACK = 'Royal is unavailable for a moment. For rooms, bookings or any request, please reach our front desk and we will gladly help. / رويال غير متاح لحظيًا، برجاء التواصل مع الاستقبال وسنسعد بخدمتك.';

@Injectable()
export class ChatbotService {
  private readonly logger = new Logger(ChatbotService.name);
  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly cfg: ConfigService<AppConfig, true>,
    private readonly llm: LlmClient,
    private readonly tools: ChatbotTools,
  ) {}

  /** Who owns a conversation: the signed-in person, or (anonymous visitors) a secret in an HttpOnly cookie. */
  ownerKey(user: Principal | undefined, anonSecret: string | undefined): { key: string; newSecret?: string } {
    if (user) return { key: `${user.type[0]}:${user.subjectId}` };
    if (anonSecret && /^[A-Za-z0-9_-]{30,80}$/.test(anonSecret)) return { key: `a:${sha(anonSecret)}` };
    const newSecret = randomBytes(24).toString('base64url');
    return { key: `a:${sha(newSecret)}`, newSecret };
  }

  async handle(user: Principal | undefined, owner: string, dto: { conversationId?: number; messageText: string }) {
    const text = dto.messageText.trim();
    if (!text) throw new BadRequestException({ code: 'VALIDATION_ERROR', message: 'Message is empty.' });
    const repo = this.ds.getRepository(ChatbotConversation);
    let conv = dto.conversationId ? await repo.findOne({ where: { conversationId: dto.conversationId } }) : null;
    // A conversation id that is not yours is treated as "no conversation": a new one starts, nothing leaks.
    if (conv && conv.ownerKey !== owner) conv = null;
    if (!conv) conv = await repo.save(repo.create({ guestId: user?.type === 'guest' ? user.subjectId : null, ownerKey: owner, topic: text.slice(0, 160) }));
    const msgs = this.ds.getRepository(ChatbotMessage);
    if ((await msgs.count({ where: { conversationId: conv.conversationId } })) >= MAX_PER_CONVERSATION)
      throw new ForbiddenException({ code: 'CONVERSATION_FULL', message: 'This conversation is full. Please start a new one.' });
    await msgs.save(msgs.create({ conversationId: conv.conversationId, senderType: 'guest', messageText: text }));

    const reply = await this.answer(user, conv.conversationId);
    const saved = await msgs.save(msgs.create({ conversationId: conv.conversationId, senderType: 'assistant', messageText: reply }));
    return { conversationId: conv.conversationId, message: { messageId: saved.messageId, senderType: 'assistant', messageText: saved.messageText, sentAt: saved.sentAt.toISOString() } };
  }

  private async answer(user: Principal | undefined, conversationId: number): Promise<string> {
    if (!this.llm.configured) return FALLBACK;
    const tz = this.cfg.get('hotelTimezone', { infer: true });
    const history = await this.ds.getRepository(ChatbotMessage).find({ where: { conversationId }, order: { messageId: 'DESC' }, take: HISTORY });
    const messages: LlmMessage[] = [
      { role: 'system', content: royalPrompt({ today: today(tz), timezone: tz, currency: this.cfg.get('currency', { infer: true }), signedIn: user ? (user.type === 'guest' ? 'guest' : 'staff') : 'no' }) },
      ...history.reverse().map(m => ({ role: m.senderType === 'guest' ? 'user' as const : 'assistant' as const, content: m.messageText })),
    ];
    try {
      for (let round = 0; round <= MAX_ROUNDS; round++) {
        const out = await this.llm.chat(messages, round < MAX_ROUNDS ? TOOLS : []);
        if (!out.toolCalls.length) return (out.content ?? '').trim().slice(0, 4000) || FALLBACK;
        messages.push({ role: 'assistant', content: out.content, toolCalls: out.toolCalls });
        for (const call of out.toolCalls) messages.push({ role: 'tool', toolCallId: call.id, content: await this.tools.run(call.name, call.arguments, user) });
      }
      return FALLBACK;
    } catch (e) {
      this.logger.error(`Chat failed: ${(e as Error).message}`);
      return FALLBACK;
    }
  }
}
