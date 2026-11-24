import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, timingSafeEqual } from 'crypto';
import { AppConfig } from '../app.config';
import { Payment } from '../database/entities';
import { PaymentStatus } from '../database/enums';
import { PaymentProvider } from './payment-provider';

/**
 * FAKE gateway for development and the university demo: our own checkout page with "Pay" / "Fail" buttons.
 * The outcome is kept in payment.status (Authorized / Failed) — the role a real gateway's server plays.
 */
@Injectable()
export class MockPaymentProvider implements PaymentProvider {
  constructor(private readonly cfg: ConfigService<AppConfig, true>) {}

  /** Signature over (paymentId, returnUrl): a tampered link or return address is rejected. */
  sign(paymentId: number, returnUrl: string): string {
    return createHmac('sha256', this.cfg.get('paymentSigningSecret', { infer: true })).update(`${paymentId}|${returnUrl}`).digest('hex');
  }
  isValid(paymentId: number, returnUrl: string, sig: string): boolean {
    const a = Buffer.from(this.sign(paymentId, returnUrl)); const b = Buffer.from(sig ?? '');
    return a.length === b.length && timingSafeEqual(a, b);
  }

  createCheckout(payment: Payment, returnUrl: string) {
    const base = this.cfg.get('publicApiUrl', { infer: true });
    const q = new URLSearchParams({ return: returnUrl, sig: this.sign(payment.paymentId, returnUrl) });
    return { checkoutUrl: `${base}/payments/mock-checkout/${payment.paymentId}?${q}`, reference: `mock_${payment.paymentId}` };
  }

  async refund(payment: Payment, _amount: number) {
    return { reference: `mock_refund_${payment.paymentId}_${Date.now()}`, status: 'Succeeded' as const };
  }

  async verify(payment: Payment) {
    if (payment.status === PaymentStatus.Authorized || payment.status === PaymentStatus.Paid) return 'paid' as const;
    if (payment.status === PaymentStatus.Failed) return 'failed' as const;
    return 'pending' as const;
  }
}
