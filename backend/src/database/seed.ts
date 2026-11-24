// Demo data so every screen has something to show.  Run:  npm run seed
// Demo password for ALL accounts: Password123!
import 'reflect-metadata';
import bcrypt from 'bcryptjs';
import { DataSource } from 'typeorm';
import { SnakeNamingStrategy } from 'typeorm-naming-strategies';
import { config } from '../app.config';
import { DbConstraintsService } from './db-constraints.service';
import { ALL_ENTITIES, Discount, Guest, HotelPolicy, Nationality, Room, RoomType, Staff } from './entities';
import { RoomStatus } from './enums';

// The seed runs outside Nest, so load backend/.env ourselves (Node 20.12+). Real environment variables still win.
try { (process as any).loadEnvFile?.('.env'); } catch { /* no .env file: defaults apply */ }

async function main() {
  const cfg = config();
  // SEED_PASSWORD lets a public demo use something other than the well-known default.
  const demoPassword = process.env.SEED_PASSWORD ?? 'Password123!';
  const db = new DataSource({ type: 'postgres', url: cfg.databaseUrl, ssl: cfg.dbSsl, entities: ALL_ENTITIES, namingStrategy: new SnakeNamingStrategy(), synchronize: cfg.dbSync });
  await db.initialize();
  await new DbConstraintsService(db).onApplicationBootstrap();
  const passwordHash = await bcrypt.hash(demoPassword, 10);

  if (await db.getRepository(Nationality).count() > 0) { console.log('Already seeded. Nothing to do.'); await db.destroy(); return; }

  const nats = await db.getRepository(Nationality).save(
    ['Egypt', 'Saudi Arabia', 'United Arab Emirates', 'Kuwait', 'United Kingdom', 'Germany', 'United States'].map(countryName => ({ countryName })));

  const types = await db.getRepository(RoomType).save([
    { typeName: 'Standard Room', capacity: 2, basePrice: 1500 },
    { typeName: 'Deluxe Room', capacity: 3, basePrice: 2500 },
    { typeName: 'Executive Suite', capacity: 4, basePrice: 4200 },
    { typeName: 'Royal Presidential Suite', capacity: 6, basePrice: 9000 },
  ]);
  const rooms: Partial<Room>[] = [];
  for (let floor = 1; floor <= 4; floor++) for (let n = 1; n <= 5; n++) {
    rooms.push({ roomNumber: `${floor}0${n}`, floor, status: RoomStatus.Available, roomTypeId: types[Math.min(floor - 1, 3)].roomTypeId });
  }
  await db.getRepository(Room).save(rooms);

  await db.getRepository(Staff).save([
    { fullName: 'Nour Admin', email: 'admin@x.com', phone: '01100000004', role: 'Admin', employmentStatus: 'Active', passwordHash },
    { fullName: 'Mona Reception', email: 'reception@x.com', phone: '01100000001', role: 'Receptionist', employmentStatus: 'Active', passwordHash },
    { fullName: 'Hassan Housekeeping', email: 'housekeeping@x.com', phone: '01100000002', role: 'Housekeeping', employmentStatus: 'Active', passwordHash },
    { fullName: 'Karim Maintenance', email: 'maintenance@x.com', phone: '01100000003', role: 'Maintenance', employmentStatus: 'Active', passwordHash },
  ]);
  await db.getRepository(Guest).save([
    { fullName: 'Ahmed Guest', email: 'guest@x.com', phone: '01000000001', nationalityId: nats[0].nationalityId, passwordHash },
    { fullName: 'Sara Ali', email: 'sara@x.com', phone: '01000000002', nationalityId: nats[2].nationalityId, passwordHash },
  ]);
  await db.getRepository(HotelPolicy).save([
    { policyType: 'Cancellation', policyText: 'Free cancellation up to 48 hours before check-in. Later cancellations are charged one night.', isActive: true },
    { policyType: 'Check-in', policyText: 'Check-in from 2 PM. Check-out until 12 PM. A valid ID is required.', isActive: true },
    { policyType: 'Pets', policyText: 'Pets are not allowed.', isActive: false },
  ]);
  const year = new Date().getFullYear();
  await db.getRepository(Discount).save([{ code: 'WELCOME10', discountType: 'Percentage', discountValue: 10, validFrom: `${year}-01-01`, validTo: `${year + 1}-12-31` }]);

  console.log(`Seeded. Accounts (password ${process.env.SEED_PASSWORD ? 'from SEED_PASSWORD' : 'Password123!'}): admin@x.com, reception@x.com, housekeeping@x.com, maintenance@x.com, guest@x.com, sara@x.com. Discount: WELCOME10`);
  await db.destroy();
}
void main();
