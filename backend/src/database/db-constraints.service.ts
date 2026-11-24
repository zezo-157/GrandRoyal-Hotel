import { Injectable, OnApplicationBootstrap } from '@nestjs/common';
import { DataSource } from 'typeorm';

/**
 * Rules the entity decorators cannot express. Runs on every start and is safe to repeat.
 * The important one: two active bookings can never overlap on the same room (even under heavy parallel requests).
 */
@Injectable()
export class DbConstraintsService implements OnApplicationBootstrap {
  constructor(private readonly db: DataSource) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.db.query('CREATE EXTENSION IF NOT EXISTS btree_gist');
    await this.addConstraint('booking_no_overlap', 'booking', `EXCLUDE USING gist (
      room_id WITH =, daterange(check_in_date, check_out_date, '[)') WITH &&
    ) WHERE (booking_status IN ('Pending','Confirmed','CheckedIn'))`);
    await this.addConstraint('booking_dates_ok', 'booking', 'CHECK (check_out_date > check_in_date)');
    await this.addConstraint('booking_guests_ok', 'booking', 'CHECK (guests_count > 0)');
    await this.addConstraint('feedback_rating_ok', 'feedback', 'CHECK (rating BETWEEN 1 AND 5)');
    await this.addConstraint('room_type_capacity_ok', 'room_type', 'CHECK (capacity > 0)');
    await this.addConstraint('discount_dates_ok', 'discount', 'CHECK (valid_to >= valid_from)');
    // At most ONE open payment attempt per booking (prevents double charging when the button is clicked twice).
    await this.db.query(`CREATE UNIQUE INDEX IF NOT EXISTS payment_one_open_per_booking ON payment (booking_id) WHERE status IN ('Pending','Authorized')`);
    // One review per stay.
    await this.db.query(`CREATE UNIQUE INDEX IF NOT EXISTS feedback_one_per_booking ON feedback (booking_id)`);
  }

  private async addConstraint(name: string, table: string, definition: string): Promise<void> {
    const found = await this.db.query('SELECT 1 FROM pg_constraint WHERE conname = $1', [name]);
    if (found.length === 0) await this.db.query(`ALTER TABLE ${table} ADD CONSTRAINT ${name} ${definition}`);
  }
}
