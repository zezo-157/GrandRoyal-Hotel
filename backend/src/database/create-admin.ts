/** Creates (or resets) the first admin on a production database:  ADMIN_EMAIL=... ADMIN_PASSWORD=... node dist/database/create-admin.js */
import 'reflect-metadata';
import bcrypt from 'bcryptjs';
import { DataSource } from 'typeorm';
import { SnakeNamingStrategy } from 'typeorm-naming-strategies';
import { config } from '../app.config';
import { ALL_ENTITIES, Staff } from './entities';

async function main() {
  const email = (process.env.ADMIN_EMAIL ?? '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD ?? '';
  if (!email.includes('@') || password.length < 10) throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD (10+ characters).');
  const ds = new DataSource({ type: 'postgres', url: config().databaseUrl, ssl: config().dbSsl, entities: ALL_ENTITIES, namingStrategy: new SnakeNamingStrategy() });
  await ds.initialize();
  const repo = ds.getRepository(Staff);
  const passwordHash = await bcrypt.hash(password, 12);
  const found = await repo.findOne({ where: { email } });
  if (found) await repo.update(found.staffId, { passwordHash, role: 'Admin', employmentStatus: 'Active' });
  else await repo.save(repo.create({ fullName: process.env.ADMIN_NAME ?? 'Hotel Admin', email, phone: process.env.ADMIN_PHONE ?? '0000000000', passwordHash, role: 'Admin', employmentStatus: 'Active' }));
  console.log(`Admin ready: ${email}`);
  await ds.destroy();
}
main().catch(e => { console.error(e.message); process.exit(1); });
