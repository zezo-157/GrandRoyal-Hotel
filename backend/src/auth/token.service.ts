import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, randomBytes } from 'node:crypto';
import { Repository } from 'typeorm';
import { AppConfig } from '../app.config';
import { RefreshToken } from '../database/entities';
import { Role } from '../database/enums';
import { Principal } from './auth.types';

const REUSE_GRACE_MS = 10_000;
const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

@Injectable()
export class TokenService {
  constructor(
    private readonly jwt: JwtService,
    private readonly cfg: ConfigService<AppConfig, true>,
    @InjectRepository(RefreshToken) private readonly refreshRepo: Repository<RefreshToken>,
  ) {}

  /** Short-lived token the browser keeps in memory and sends as "Authorization: Bearer ...". */
  async signAccess(p: Principal): Promise<{ token: string; expiresIn: number }> {
    const expiresIn = this.cfg.get('accessTtlSeconds', { infer: true });
    const token = await this.jwt.signAsync({ sub: String(p.subjectId), typ: p.type, role: p.role, email: p.email }, { expiresIn });
    return { token, expiresIn };
  }

  async verifyAccess(token: string): Promise<Principal | null> {
    try {
      const d = await this.jwt.verifyAsync<{ sub: string; typ: 'guest' | 'staff'; role: Role; email: string }>(token);
      if (!d.sub || (d.typ !== 'guest' && d.typ !== 'staff')) return null;
      return { subjectId: Number(d.sub), type: d.typ, role: d.role, email: d.email };
    } catch { return null; }
  }

  /** Long-lived random token for the HttpOnly cookie. Only its SHA-256 hash is stored, so a DB leak is harmless. */
  async issueRefresh(p: Principal): Promise<{ raw: string; maxAgeMs: number }> {
    const raw = randomBytes(48).toString('base64url');
    const maxAgeMs = this.cfg.get('refreshTtlDays', { infer: true }) * 86_400_000;
    await this.refreshRepo.insert({
      tokenHash: sha256(raw),
      guestId: p.type === 'guest' ? p.subjectId : null,
      staffId: p.type === 'staff' ? p.subjectId : null,
      expiresAt: new Date(Date.now() + maxAgeMs),
    });
    return { raw, maxAgeMs };
  }

  /**
   * Use a refresh token once. Returns who it belonged to, or null if invalid.
   * One atomic UPDATE, so two parallel requests cannot both succeed with the same token.
   * If an OLD (already used) token shows up later, someone may have stolen it: revoke everything for that user.
   */
  async consumeRefresh(raw: string): Promise<{ type: 'guest' | 'staff'; subjectId: number } | null> {
    const hash = sha256(raw);
    // Raw SQL on purpose: UPDATE ... RETURNING in one statement is what makes this safe under parallel requests.
    // (TypeORM returns [rows, count] for UPDATE statements on PostgreSQL.)
    const result = await this.refreshRepo.query(
      'UPDATE refresh_token SET revoked_at = now() WHERE token_hash = $1 AND revoked_at IS NULL AND expires_at > now() RETURNING guest_id, staff_id',
      [hash],
    );
    const rows = (Array.isArray(result[0]) ? result[0] : result) as { guest_id: number | null; staff_id: number | null }[];
    const row = rows[0];
    if (row) return row.guest_id ? { type: 'guest', subjectId: row.guest_id } : { type: 'staff', subjectId: row.staff_id! };

    const old = await this.refreshRepo.findOne({ where: { tokenHash: hash } });
    if (old?.revokedAt && Date.now() - old.revokedAt.getTime() > REUSE_GRACE_MS) {
      await this.revokeAllFor(old.guestId, old.staffId);
    }
    return null;
  }

  async revoke(raw: string): Promise<void> {
    await this.refreshRepo.createQueryBuilder().update(RefreshToken).set({ revokedAt: () => 'now()' })
      .where('token_hash = :hash AND revoked_at IS NULL', { hash: sha256(raw) }).execute();
  }

  /** Log a person out everywhere (used on password change and when staff are deactivated). */
  async revokeAllFor(guestId: number | null, staffId: number | null): Promise<void> {
    const qb = this.refreshRepo.createQueryBuilder().update(RefreshToken).set({ revokedAt: () => 'now()' });
    if (guestId) await qb.where('guest_id = :guestId AND revoked_at IS NULL', { guestId }).execute();
    else if (staffId) await qb.where('staff_id = :staffId AND revoked_at IS NULL', { staffId }).execute();
  }
}
