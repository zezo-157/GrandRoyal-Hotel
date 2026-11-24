import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppConfig } from '../app.config';

export interface ToolCall { id: string; name: string; arguments: string }
export type LlmMessage =
  | { role: 'system' | 'user'; content: string }
  | { role: 'assistant'; content: string | null; toolCalls?: ToolCall[] }
  | { role: 'tool'; toolCallId: string; content: string };
export interface ToolSpec { name: string; description: string; parameters: Record<string, unknown> }
export interface LlmReply { content: string | null; toolCalls: ToolCall[] }

/** Anything that can answer a chat. Swap it in tests, or point the real one at any OpenAI-compatible server. */
export abstract class LlmClient {
  abstract get configured(): boolean;
  abstract chat(messages: LlmMessage[], tools: ToolSpec[]): Promise<LlmReply>;
}

/**
 * Works with any server that speaks the OpenAI "chat/completions" format: OpenRouter, Groq, Together,
 * Ollama (http://localhost:11434/v1), vLLM, LM Studio... Set LLM_BASE_URL, LLM_API_KEY, LLM_MODEL in .env.
 */
@Injectable()
export class OpenAiCompatibleClient extends LlmClient {
  private readonly logger = new Logger('Llm');
  private readonly base: string; private readonly key: string; private readonly model: string; private readonly timeout: number;

  constructor(cfg: ConfigService<AppConfig, true>) {
    super();
    this.base = cfg.get('llmBaseUrl', { infer: true }).replace(/\/+$/, '');
    this.key = cfg.get('llmApiKey', { infer: true });
    this.model = cfg.get('llmModel', { infer: true });
    this.timeout = cfg.get('llmTimeoutMs', { infer: true });
  }

  get configured() { return !!this.base && !!this.model; }

  async chat(messages: LlmMessage[], tools: ToolSpec[]): Promise<LlmReply> {
    const body = {
      model: this.model, temperature: 0.4, max_tokens: 700,
      messages: messages.map(m => m.role === 'assistant'
        ? { role: 'assistant', content: m.content, ...(m.toolCalls?.length ? { tool_calls: m.toolCalls.map(t => ({ id: t.id, type: 'function', function: { name: t.name, arguments: t.arguments } })) } : {}) }
        : m.role === 'tool' ? { role: 'tool', tool_call_id: m.toolCallId, content: m.content } : m),
      ...(tools.length ? { tools: tools.map(t => ({ type: 'function', function: t })), tool_choice: 'auto' } : {}),
    };
    const res = await fetch(`${this.base}/chat/completions`, {
      method: 'POST', signal: AbortSignal.timeout(this.timeout),
      headers: { 'Content-Type': 'application/json', ...(this.key ? { Authorization: `Bearer ${this.key}` } : {}) },
      body: JSON.stringify(body),
    });
    if (!res.ok) { this.logger.error(`LLM answered ${res.status}: ${(await res.text()).slice(0, 300)}`); throw new Error(`LLM ${res.status}`); }
    const json = (await res.json()) as { choices?: { message?: { content?: string | null; tool_calls?: { id: string; function: { name: string; arguments: string } }[] } }[] };
    const m = json.choices?.[0]?.message;
    if (!m) throw new Error('LLM returned no message');
    return { content: m.content ?? null, toolCalls: (m.tool_calls ?? []).map(t => ({ id: t.id, name: t.function.name, arguments: t.function.arguments })) };
  }
}
