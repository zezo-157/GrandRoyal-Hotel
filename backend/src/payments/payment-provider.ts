import { Payment } from '../database/entities';

/** What the rest of the app needs from a payment gateway. A real one (Paymob, Stripe...) implements the same two methods. */
export interface PaymentProvider {
  /** Start a payment; returns where to send the guest's browser. */
  createCheckout(payment: Payment, returnUrl: string): { checkoutUrl: string; reference: string };
  /** Ask the gateway what really happened. The browser is never trusted for this. */
  /** Return money to the guest. */
  refund(payment: Payment, amount: number): Promise<{ reference: string; status: 'Succeeded' | 'Processing' | 'Failed' }>;
  verify(payment: Payment): Promise<'paid' | 'failed' | 'pending'>;
}
export const PAYMENT_PROVIDER = Symbol('PAYMENT_PROVIDER');
