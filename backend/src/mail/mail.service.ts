import { Global, Injectable, Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import nodemailer, { Transporter } from 'nodemailer';
import { AppConfig } from '../app.config';

/** Sends email through SMTP. Without SMTP_HOST (local dev) the message is only logged, so nothing breaks. */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transport: Transporter | null;
  private readonly from: string;

  constructor(cfg: ConfigService<AppConfig, true>) {
    const host = cfg.get('smtpHost', { infer: true });
    this.from = cfg.get('mailFrom', { infer: true });
    this.transport = host
      ? nodemailer.createTransport({
          host, port: cfg.get('smtpPort', { infer: true }), secure: cfg.get('smtpPort', { infer: true }) === 465,
          auth: cfg.get('smtpUser', { infer: true }) ? { user: cfg.get('smtpUser', { infer: true }), pass: cfg.get('smtpPass', { infer: true }) } : undefined,
        })
      : null;
  }

  async send(to: string, subject: string, text: string): Promise<void> {
    if (!this.transport) { this.logger.warn(`[mail not configured] to=${to} subject="${subject}"\n${text}`); return; }
    try { await this.transport.sendMail({ from: this.from, to, subject, text }); }
    catch (e) { this.logger.error(`Could not send email to ${to}: ${(e as Error).message}`); }
  }
}

@Global() @Module({ providers: [MailService], exports: [MailService] })
export class MailModule {}
