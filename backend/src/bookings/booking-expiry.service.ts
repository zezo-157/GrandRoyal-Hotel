import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { AppConfig } from '../app.config';

/** An unpaid (Pending) booking holds a room only for PENDING_HOLD_MINUTES; then the room is released. */
@Injectable()
export class BookingExpiryService {
  private readonly log = new Logger('BookingExpiry');
  constructor(@InjectDataSource() private readonly ds: DataSource, private readonly cfg: ConfigService<AppConfig, true>) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async tick() { try { await this.releaseExpired(); } catch (e) { this.log.error(String(e)); } }

  /** Returns how many bookings were released. Bookings with money already received (Authorized) are never touched. */
  async releaseExpired(): Promise<number> {
    const minutes = this.cfg.get('pendingHoldMinutes', { infer: true });
    return this.ds.transaction(async tx => {
      const res = await tx.query(
        `UPDATE booking SET booking_status = 'Cancelled'
         WHERE booking_status = 'Pending' AND created_at < now() - ($1 || ' minutes')::interval
           AND NOT EXISTS (SELECT 1 FROM payment p WHERE p.booking_id = booking.booking_id AND p.status IN ('Authorized','Paid'))
         RETURNING booking_id`, [String(minutes)]);
      // TypeORM returns [rows, count] for UPDATE ... RETURNING on Postgres; plain rows otherwise.
      const rows: { booking_id: number }[] = Array.isArray(res[0]) ? res[0] : res;
      const ids = rows.map(r => r.booking_id);
      if (ids.length) {
        await tx.query(`UPDATE payment SET status = 'Failed' WHERE status = 'Pending' AND booking_id = ANY($1)`, [ids]);
        this.log.log(`Released ${ids.length} unpaid booking(s)`);
      }
      return ids.length;
    });
  }
}
