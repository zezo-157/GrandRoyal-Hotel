import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { AppConfig } from '../app.config';
import { isRealDay } from '../common/dates';
import { referenceFor } from '../bookings/booking.mapper';
import { ReportQueryDto } from './admin.dto';

const MAX_DAYS = 366;
const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 1000) / 10 : 0);
const num = (v: unknown) => Math.round(Number(v ?? 0) * 100) / 100;

@Injectable()
export class ReportsService {
  constructor(@InjectDataSource() private readonly ds: DataSource, private readonly cfg: ConfigService<AppConfig, true>) {}

  async build(q: ReportQueryDto) {
    const bad = (m: string): never => { throw new BadRequestException({ code: 'VALIDATION_ERROR', message: m }); };
    if (!isRealDay(q.from) || !isRealDay(q.to)) bad('from and to must be real dates (YYYY-MM-DD).');
    if (q.to < q.from) bad('"to" must not be before "from".');
    if ((Date.parse(q.to) - Date.parse(q.from)) / 86_400_000 + 1 > MAX_DAYS) bad(`A report can cover at most ${MAX_DAYS} days.`);
    const tz = this.cfg.get('hotelTimezone', { infer: true });
    const p = [q.from, q.to, tz];
    const days = `SELECT d::date AS day FROM generate_series($1::date, $2::date, '1 day') d`;

    const rooms = Number((await this.ds.query(`SELECT COUNT(*) c FROM room WHERE is_active`))[0].c);
    const occ: { date: string; occupiedRooms: number }[] = await this.ds.query(
      `WITH days AS (${days}) SELECT to_char(day,'YYYY-MM-DD') AS date,
         (SELECT COUNT(*) FROM booking b WHERE b.booking_status IN ('Confirmed','CheckedIn','CheckedOut') AND b.check_in_date <= day AND b.check_out_date > day)::int AS "occupiedRooms"
       FROM days ORDER BY day`, [q.from, q.to]);
    const money: { date: string; payments: string; refunds: string }[] = await this.ds.query(
      `WITH days AS (${days}) SELECT to_char(day,'YYYY-MM-DD') AS date,
         COALESCE((SELECT SUM(amount) FROM payment WHERE status IN ('Paid','PartiallyRefunded','Refunded') AND (payment_date AT TIME ZONE $3)::date = day),0) AS payments,
         COALESCE((SELECT SUM(amount) FROM refund WHERE status <> 'Failed' AND (refund_date AT TIME ZONE $3)::date = day),0) AS refunds
       FROM days ORDER BY day`, p);
    const ops = (await this.ds.query(
      `WITH days AS (${days}) SELECT to_char(day,'YYYY-MM-DD') AS date,
         (SELECT COUNT(*) FROM cleaning_task WHERE (scheduled_at AT TIME ZONE $3)::date = day)::int AS "cleaningTasksScheduled",
         (SELECT COUNT(*) FROM cleaning_task WHERE status='Completed' AND (completed_at AT TIME ZONE $3)::date = day)::int AS "cleaningTasksCompleted",
         (SELECT COUNT(*) FROM maintenance_issue WHERE (reported_at AT TIME ZONE $3)::date = day)::int AS "maintenanceIssuesReported",
         (SELECT COUNT(*) FROM service_request WHERE (requested_at AT TIME ZONE $3)::date = day)::int AS "serviceRequests"
       FROM days ORDER BY day`, p)) as Record<string, string | number>[];
    const bookingCount = Number((await this.ds.query(`SELECT COUNT(*) c FROM booking WHERE (created_at AT TIME ZONE $3)::date BETWEEN $1::date AND $2::date`, p))[0].c);
    const scheduled = Number((await this.ds.query(`SELECT COUNT(*) c FROM cleaning_task WHERE (scheduled_at AT TIME ZONE $3)::date BETWEEN $1::date AND $2::date`, p))[0].c);
    const completed = Number((await this.ds.query(`SELECT COUNT(*) c FROM cleaning_task WHERE status='Completed' AND (scheduled_at AT TIME ZONE $3)::date BETWEEN $1::date AND $2::date`, p))[0].c);

    const occRows = occ.map(r => ({ date: r.date, occupiedRooms: r.occupiedRooms, totalRooms: rooms, occupancyRate: pct(r.occupiedRooms, rooms) }));
    const revRows = money.map(r => ({ date: r.date, payments: num(r.payments), refunds: num(r.refunds), net: num(Number(r.payments) - Number(r.refunds)) }));
    const summary = {
      totalRevenue: num(revRows.reduce((a, r) => a + r.net, 0)), currency: this.cfg.get('currency', { infer: true }),
      occupancyRate: occRows.length ? Math.round((occRows.reduce((a, r) => a + r.occupancyRate, 0) / occRows.length) * 10) / 10 : 0,
      bookingCount, taskCompletionRate: pct(completed, scheduled),
    };
    let rows: Record<string, string | number | boolean | null>[];
    if (q.reportType === 'occupancy') rows = occRows;
    else if (q.reportType === 'revenue') rows = revRows;
    else if (q.reportType === 'operations') rows = ops;
    else {
      const b = await this.ds.query(
        `SELECT b.booking_id, g.full_name, r.room_number, t.type_name, b.check_in_date::text AS ci, b.check_out_date::text AS co, b.booking_status, b.price_at_booking
         FROM booking b JOIN guest g USING (guest_id) JOIN room r USING (room_id) JOIN room_type t USING (room_type_id)
         WHERE (b.created_at AT TIME ZONE $3)::date BETWEEN $1::date AND $2::date ORDER BY b.booking_id DESC LIMIT 2000`, p);
      rows = b.map((x: Record<string, string | number>) => ({ bookingReference: referenceFor(Number(x.booking_id)), guest: x.full_name, room: x.room_number, roomType: x.type_name, checkInDate: x.ci, checkOutDate: x.co, status: x.booking_status, price: num(x.price_at_booking) }));
    }
    return { reportType: q.reportType, from: q.from, to: q.to, generatedAt: new Date().toISOString(), summary, rows };
  }
}
