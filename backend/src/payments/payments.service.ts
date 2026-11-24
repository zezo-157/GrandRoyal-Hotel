import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { AppConfig } from '../app.config';
import { Principal } from '../auth/auth.types';
import { Booking, Payment } from '../database/entities';
import { BookingStatus, PaymentStatus, Role } from '../database/enums';
import { PAYMENT_PROVIDER, PaymentProvider } from './payment-provider';
import { RefundsService } from './refunds.service';

const isStaff = (u: Principal) => u.role === Role.Admin || u.role === Role.Receptionist;
export const METHODS = ['card', 'wallet'] as const;

@Injectable()
export class PaymentsService {
  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    @Inject(PAYMENT_PROVIDER) private readonly provider: PaymentProvider,
    private readonly cfg: ConfigService<AppConfig, true>,
    private readonly refunds: RefundsService,
  ) {}

  private view(p: Payment) { return { ...p, currency: this.cfg.get('currency', { infer: true }) }; }
  private notFound(): never { throw new NotFoundException({ code: 'NOT_FOUND', message: 'Not found.' }); }

  /** The return address must be on OUR frontend, otherwise this endpoint could be abused as an open redirect. */
  private assertReturnUrl(url: string) {
    let origin: string | null = null;
    try { origin = new URL(url).origin; } catch { /* handled below */ }
    if (origin !== this.cfg.get('frontendOrigin', { infer: true }))
      throw new BadRequestException({ code: 'VALIDATION_ERROR', message: 'returnUrl must point to this website.' });
  }

  async create(user: Principal, body: { bookingId: number; method: string; returnUrl: string }) {
    this.assertReturnUrl(body.returnUrl);
    return this.ds.transaction(async tx => {
      const booking = await tx.getRepository(Booking).createQueryBuilder('b').setLock('pessimistic_write', undefined, ['b'])
        .where('b.booking_id = :id', { id: body.bookingId }).getOne();
      if (!booking || (!isStaff(user) && !(user.type === 'guest' && booking.guestId === user.subjectId))) this.notFound();
      if (booking!.bookingStatus !== BookingStatus.Pending)
        throw new ConflictException({ code: 'BOOKING_NOT_PAYABLE', message: `This booking is ${booking!.bookingStatus}; nothing to pay.` });

      const repo = tx.getRepository(Payment);
      // Clicking "Pay" twice must not create two charges: reuse the open attempt (a DB unique index backs this up).
      let payment = await repo.findOne({ where: { bookingId: booking!.bookingId, status: PaymentStatus.Pending } });
      if (!payment) {
        if (await repo.exist({ where: { bookingId: booking!.bookingId, status: PaymentStatus.Authorized } }))
          throw new ConflictException({ code: 'PAYMENT_IN_PROGRESS', message: 'Payment already received; confirming.' });
        payment = await repo.save(repo.create({ bookingId: booking!.bookingId, amount: booking!.priceAtBooking, method: body.method, status: PaymentStatus.Pending, gatewayReference: null }));
      } else payment.method = body.method;
      const { checkoutUrl, reference } = this.provider.createCheckout(payment, body.returnUrl);
      payment.gatewayReference = reference;
      await repo.save(payment);
      return { payment: this.view(payment), checkoutUrl };
    });
  }

  /** Called by the frontend after the guest returns from the gateway. Idempotent. */
  async verify(user: Principal, paymentId: number) {
    const payment = await this.ds.getRepository(Payment).findOne({ where: { paymentId }, relations: { booking: true } });
    if (!payment || (!isStaff(user) && !(user.type === 'guest' && payment.booking.guestId === user.subjectId))) this.notFound();
    const p = payment!;
    if (p.status === PaymentStatus.Paid) return { payment: this.view(p) };

    const outcome = await this.provider.verify(p);
    if (outcome === 'pending') return { payment: this.view(p) };
    if (outcome === 'failed') {
      if (p.status !== PaymentStatus.Failed) await this.ds.getRepository(Payment).update(p.paymentId, { status: PaymentStatus.Failed });
      return { payment: this.view({ ...p, status: PaymentStatus.Failed }) };
    }
    const result = await this.ds.transaction(async tx => {
      const booking = await tx.getRepository(Booking).createQueryBuilder('b').setLock('pessimistic_write')
        .where('b.booking_id = :id', { id: p.bookingId }).getOne();
      if (booking!.bookingStatus === BookingStatus.Cancelled) {
        // Rare race (the hold expired while the guest was paying): money is returned automatically.
        await tx.getRepository(Payment).update(p.paymentId, { status: PaymentStatus.Paid });
        await this.refunds.issue(tx, p.bookingId, p.amount);
        return { expired: true as const };
      }
      await tx.getRepository(Payment).update(p.paymentId, { status: PaymentStatus.Paid });
      if (booking!.bookingStatus === BookingStatus.Pending) await tx.getRepository(Booking).update(p.bookingId, { bookingStatus: BookingStatus.Confirmed });
      return { expired: false as const };
    });
    if (result.expired)
      throw new ConflictException({ code: 'BOOKING_EXPIRED', message: 'This booking expired before payment completed. Your payment has been refunded automatically.' });
    return { payment: this.view({ ...p, status: PaymentStatus.Paid }) };
  }
}
