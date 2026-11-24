import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { AppConfig } from '../app.config';
import { Principal } from '../auth/auth.types';
import { Payment, Refund } from '../database/entities';
import { PaymentStatus, RefundStatus, Role } from '../database/enums';
import { PAYMENT_PROVIDER, PaymentProvider } from './payment-provider';

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

@Injectable()
export class RefundsService {
  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    @Inject(PAYMENT_PROVIDER) private readonly provider: PaymentProvider,
    private readonly cfg: ConfigService<AppConfig, true>,
  ) {}

  /** Money already paid for a booking minus what was already given back. */
  async netPaid(m: EntityManager, bookingId: number): Promise<{ net: number; payments: Payment[] }> {
    const payments = await m.getRepository(Payment).find({ where: { bookingId }, order: { paymentId: 'ASC' } });
    const paid = payments.filter(p => p.status === PaymentStatus.Paid || p.status === PaymentStatus.PartiallyRefunded || p.status === PaymentStatus.Authorized);
    const ids = paid.map(p => p.paymentId);
    const refunded = ids.length
      ? Number((await m.query(`SELECT COALESCE(SUM(amount),0) s FROM refund WHERE payment_id = ANY($1) AND status <> 'Failed'`, [ids]))[0].s)
      : 0;
    return { net: round2(paid.reduce((a, p) => a + p.amount, 0) - refunded), payments: paid };
  }

  /** Give back `amount` (spread over the booking's paid payments, oldest first). Returns the refund rows created. */
  async issue(m: EntityManager, bookingId: number, amount: number): Promise<Refund[]> {
    let left = round2(amount);
    const out: Refund[] = [];
    if (left <= 0) return out;
    for (const p of (await this.netPaid(m, bookingId)).payments) {
      if (left <= 0) break;
      const already = Number((await m.query(`SELECT COALESCE(SUM(amount),0) s FROM refund WHERE payment_id=$1 AND status <> 'Failed'`, [p.paymentId]))[0].s);
      const room = round2(p.amount - already);
      const part = Math.min(room, left);
      if (part <= 0) continue;
      const res = await this.provider.refund(p, part);
      const refund = await m.getRepository(Refund).save(m.getRepository(Refund).create({ paymentId: p.paymentId, amount: part, status: res.status as RefundStatus }));
      if (res.status !== 'Failed') {
        const full = round2(already + part) >= p.amount;
        await m.getRepository(Payment).update(p.paymentId, { status: full ? PaymentStatus.Refunded : PaymentStatus.PartiallyRefunded });
      }
      out.push(refund); left = round2(left - part);
    }
    return out;
  }

  async get(user: Principal, refundId: number) {
    const r = await this.ds.getRepository(Refund).createQueryBuilder('r')
      .innerJoin(Payment, 'p', 'p.payment_id = r.payment_id').innerJoin('booking', 'b', 'b.booking_id = p.booking_id')
      .addSelect('b.guest_id', 'guest_id').where('r.refund_id = :refundId', { refundId }).getRawAndEntities();
    const staff = user.role === Role.Admin || user.role === Role.Receptionist;
    if (!r.entities[0] || (!staff && !(user.type === 'guest' && r.raw[0].guest_id === user.subjectId)))
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Refund not found.' });
    return { ...r.entities[0], currency: this.cfg.get('currency', { infer: true }) };
  }
}
