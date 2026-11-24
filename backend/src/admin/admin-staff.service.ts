import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { randomBytes } from 'crypto';
import { DataSource } from 'typeorm';
import { Principal } from '../auth/auth.types';
import { TokenService } from '../auth/token.service';
import { Staff } from '../database/entities';
import { Role } from '../database/enums';
import { CreateStaffDto, UpdateStaffDto } from './admin.dto';

/** 16 chars, letters+digits, no look-alikes. Shown ONCE to the admin, who hands it over; the staff member then changes it. */
const tempPassword = () => { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'; const b = randomBytes(16); return Array.from(b, x => A[x % A.length]).join('') + '#7'; };

@Injectable()
export class AdminStaffService {
  constructor(@InjectDataSource() private readonly ds: DataSource, private readonly tokens: TokenService) {}
  private repo() { return this.ds.getRepository(Staff); }

  list() { return this.repo().find({ order: { staffId: 'ASC' } }); }

  async create(dto: CreateStaffDto) {
    const email = dto.email;
    const guestUsesIt = (await this.ds.query('SELECT 1 FROM guest WHERE email=$1', [email])).length > 0;
    if (guestUsesIt || (await this.repo().exist({ where: { email } }))) throw new ConflictException({ code: 'EMAIL_IN_USE', message: 'This email is already registered.' });
    const password = tempPassword();
    const saved = await this.repo().save(this.repo().create({ ...dto, passwordHash: await bcrypt.hash(password, 12) }));
    return { ...(await this.repo().findOneOrFail({ where: { staffId: saved.staffId } })), temporaryPassword: password };
  }

  async update(actor: Principal, id: number, dto: UpdateStaffDto) {
    await this.ds.transaction(async tx => {
      // Lock all admins so two concurrent demotions cannot remove the last one.
      await tx.query(`SELECT staff_id FROM staff WHERE role='Admin' FOR UPDATE`);
      const s = await tx.getRepository(Staff).findOne({ where: { staffId: id } });
      if (!s) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Staff member not found.' });
      if (dto.email && dto.email !== s.email) {
        const taken = (await tx.query('SELECT 1 FROM guest WHERE email=$1', [dto.email])).length > 0 || await tx.getRepository(Staff).exist({ where: { email: dto.email } });
        if (taken) throw new ConflictException({ code: 'EMAIL_IN_USE', message: 'This email is already registered.' });
      }
      const losesAdmin = s.role === Role.Admin && s.employmentStatus === 'Active' && ((dto.role && dto.role !== Role.Admin) || (dto.employmentStatus && dto.employmentStatus !== 'Active'));
      if (losesAdmin) {
        if (s.staffId === actor.subjectId) throw new ConflictException({ code: 'CANNOT_DEMOTE_SELF', message: 'You cannot remove your own admin access.' });
        const others = Number((await tx.query(`SELECT COUNT(*) c FROM staff WHERE role='Admin' AND employment_status='Active' AND staff_id <> $1`, [id]))[0].c);
        if (others === 0) throw new ConflictException({ code: 'LAST_ADMIN', message: 'There must be at least one active admin.' });
      }
      if (Object.keys(dto).length) await tx.getRepository(Staff).update(id, dto);
      // Deactivated / changed role: end their sessions so they cannot refresh into the old role.
      if ((dto.employmentStatus && dto.employmentStatus !== 'Active') || (dto.role && dto.role !== s.role)) await this.tokens.revokeAllFor(null, id);
    });
    return this.repo().findOneOrFail({ where: { staffId: id } });
  }

  /** New temporary password (shown once) and every session of that person is ended. */
  async resetPassword(id: number) {
    const s = await this.repo().findOne({ where: { staffId: id } });
    if (!s) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Staff member not found.' });
    const password = tempPassword();
    await this.repo().update(id, { passwordHash: await bcrypt.hash(password, 12) });
    await this.tokens.revokeAllFor(null, id);
    return { staffId: id, temporaryPassword: password };
  }
}
