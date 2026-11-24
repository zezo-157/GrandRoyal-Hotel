import { ConflictException, Injectable, Logger, UnauthorizedException, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import bcrypt from 'bcryptjs';
import { createHash, randomBytes } from 'node:crypto';
import { IsNull, Repository } from 'typeorm';
import { MailService } from '../mail/mail.service';
import { AppConfig } from '../app.config';
import { Guest, Nationality, PasswordResetToken, Staff } from '../database/entities';
import { Role } from '../database/enums';
import { ChangePasswordDto, ForgotPasswordDto, LoginDto, RegisterDto, ResetPasswordDto } from './auth.dto';
import { AuthSession, Principal } from './auth.types';
import { TokenService } from './token.service';

const BCRYPT_COST = 12;
/** Compared against when the email is unknown, so "wrong email" and "wrong password" take the same time. */
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', BCRYPT_COST);

export interface SessionWithRefresh { session: AuthSession; refresh: { raw: string; maxAgeMs: number } }

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    @InjectRepository(Guest) private readonly guests: Repository<Guest>,
    @InjectRepository(Staff) private readonly staff: Repository<Staff>,
    @InjectRepository(Nationality) private readonly nationalities: Repository<Nationality>,
    @InjectRepository(PasswordResetToken) private readonly resets: Repository<PasswordResetToken>,
    private readonly tokens: TokenService,
    private readonly mail: MailService,
    private readonly cfg: ConfigService<AppConfig, true>,
  ) {}

  async register(dto: RegisterDto): Promise<SessionWithRefresh> {
    if (await this.emailInUse(dto.email)) throw new ConflictException({ code: 'EMAIL_TAKEN', message: 'An account with this email already exists.' });
    if (!(await this.nationalities.existsBy({ nationalityId: dto.nationalityId }))) {
      throw new BadRequestException({ code: 'VALIDATION_ERROR', message: 'Unknown nationality.' });
    }
    const guest = await this.guests.save(this.guests.create({
      fullName: dto.fullName, email: dto.email, phone: dto.phone, nationalityId: dto.nationalityId,
      passwordHash: await bcrypt.hash(dto.password, BCRYPT_COST),
    }));
    return this.startSession({ subjectId: guest.guestId, type: 'guest', role: Role.Guest, email: guest.email });
  }

  async login(dto: LoginDto): Promise<SessionWithRefresh> {
    const account = await this.findAccount(dto.email);
    const passwordOk = await bcrypt.compare(dto.password, account?.passwordHash ?? DUMMY_HASH);
    // Same error for unknown email, wrong password and disabled account: never reveal which one it was.
    if (!account || !passwordOk || !account.active) {
      throw new UnauthorizedException({ code: 'INVALID_CREDENTIALS', message: 'Incorrect email or password.' });
    }
    return this.startSession(account.principal);
  }

  /** Cookie in -> new cookie + new access token out. The old cookie stops working immediately. */
  async refresh(rawToken: string | undefined): Promise<SessionWithRefresh> {
    const owner = rawToken ? await this.tokens.consumeRefresh(rawToken) : null;
    const principal = owner ? await this.principalFor(owner.type, owner.subjectId) : null;
    if (!principal) throw new UnauthorizedException({ code: 'UNAUTHORIZED', message: 'Session expired. Please sign in again.' });
    return this.startSession(principal);
  }

  async logout(rawToken: string | undefined): Promise<void> {
    if (rawToken) await this.tokens.revoke(rawToken);
  }

  /** Always answers the same way (never reveals whether the email exists). Emails a single-use link. */
  async forgotPassword(dto: ForgotPasswordDto): Promise<void> {
    const account = await this.findAccount(dto.email);
    if (!account || !account.active) return;
    const { type, subjectId } = account.principal;
    const raw = randomBytes(32).toString('base64url');
    const minutes = this.cfg.get('resetTokenMinutes', { infer: true });
    await this.resets.save(this.resets.create({
      tokenHash: createHash('sha256').update(raw).digest('hex'),
      guestId: type === 'guest' ? subjectId : null, staffId: type === 'staff' ? subjectId : null,
      expiresAt: new Date(Date.now() + minutes * 60_000), usedAt: null,
    }));
    const link = `${this.cfg.get('frontendOrigin', { infer: true })}/reset-password?token=${raw}`;
    await this.mail.send(dto.email, 'Reset your Grand Royal password',
      `We received a request to reset your password.\n\nOpen this link within ${minutes} minutes:\n${link}\n\nIf it was not you, ignore this email; your password stays the same.`);
  }

  /** Single use, expires, and ends every session of that account. */
  async resetPassword(dto: ResetPasswordDto): Promise<void> {
    const bad = () => new BadRequestException({ code: 'INVALID_RESET_TOKEN', message: 'This reset link is invalid or has expired. Request a new one.' });
    const hash = createHash('sha256').update(dto.token).digest('hex');
    const row = await this.resets.findOne({ where: { tokenHash: hash, usedAt: IsNull() } });
    if (!row || row.expiresAt.getTime() < Date.now()) throw bad();
    const claimed = await this.resets.update({ resetId: row.resetId, usedAt: IsNull() }, { usedAt: new Date() });
    if (!claimed.affected) throw bad();
    const passwordHash = await bcrypt.hash(dto.newPassword, BCRYPT_COST);
    if (row.guestId) await this.guests.update(row.guestId, { passwordHash });
    else if (row.staffId) await this.staff.update(row.staffId, { passwordHash });
    await this.resets.update({ guestId: row.guestId ?? IsNull(), staffId: row.staffId ?? IsNull(), usedAt: IsNull() }, { usedAt: new Date() });
    await this.tokens.revokeAllFor(row.guestId, row.staffId);
  }

  /** Needs the current password (a stolen access token alone cannot take over the account). Logs out all other devices. */
  async changePassword(p: Principal, dto: ChangePasswordDto): Promise<void> {
    const account = await this.findAccount(p.email);
    const ok = await bcrypt.compare(dto.currentPassword, account?.passwordHash ?? DUMMY_HASH);
    if (!account || account.principal.subjectId !== p.subjectId || account.principal.type !== p.type || !ok)
      throw new UnauthorizedException({ code: 'INVALID_CREDENTIALS', message: 'Current password is incorrect.' });
    if (dto.newPassword === dto.currentPassword) throw new BadRequestException({ code: 'VALIDATION_ERROR', message: 'Choose a different password.' });
    const passwordHash = await bcrypt.hash(dto.newPassword, BCRYPT_COST);
    if (p.type === 'guest') await this.guests.update(p.subjectId, { passwordHash });
    else await this.staff.update(p.subjectId, { passwordHash });
    await this.tokens.revokeAllFor(p.type === 'guest' ? p.subjectId : null, p.type === 'staff' ? p.subjectId : null);
  }

  async currentUser(p: Principal) {
    return (await this.buildUser(p.type, p.subjectId)) ?? (() => { throw new UnauthorizedException('Account no longer exists.'); })();
  }

  // ---- helpers -------------------------------------------------------------------------------

  private async startSession(p: Principal): Promise<SessionWithRefresh> {
    const user = await this.buildUser(p.type, p.subjectId);
    if (!user) throw new UnauthorizedException('Account no longer exists.');
    const access = await this.tokens.signAccess(p);
    const refresh = await this.tokens.issueRefresh(p);
    return { session: { accessToken: access.token, expiresIn: access.expiresIn, user }, refresh };
  }

  private async emailInUse(email: string): Promise<boolean> {
    return (await this.guests.existsBy({ email })) || (await this.staff.existsBy({ email }));
  }

  private async findAccount(email: string): Promise<{ passwordHash: string; active: boolean; principal: Principal } | null> {
    const g = await this.guests.createQueryBuilder('g').addSelect('g.passwordHash').where('g.email = :email', { email }).getOne();
    if (g) return { passwordHash: g.passwordHash, active: true, principal: { subjectId: g.guestId, type: 'guest', role: Role.Guest, email: g.email } };
    const s = await this.staff.createQueryBuilder('s').addSelect('s.passwordHash').where('s.email = :email', { email }).getOne();
    if (s) return { passwordHash: s.passwordHash, active: s.employmentStatus === 'Active', principal: { subjectId: s.staffId, type: 'staff', role: s.role as Role, email: s.email } };
    return null;
  }

  private async principalFor(type: 'guest' | 'staff', id: number): Promise<Principal | null> {
    if (type === 'guest') { const g = await this.guests.findOneBy({ guestId: id }); return g && { subjectId: id, type, role: Role.Guest, email: g.email }; }
    const s = await this.staff.findOneBy({ staffId: id });
    return s && s.employmentStatus === 'Active' ? { subjectId: id, type, role: s.role as Role, email: s.email } : null;
  }

  private async buildUser(type: 'guest' | 'staff', id: number) {
    if (type === 'guest') {
      const g = await this.guests.findOneBy({ guestId: id });
      return g && { guestId: g.guestId, fullName: g.fullName, email: g.email, phone: g.phone, nationalityId: g.nationalityId, roles: [Role.Guest as string] };
    }
    const s = await this.staff.findOneBy({ staffId: id });
    // Staff have no nationality in the ERD, so nationalityId is 0 for them.
    return s && { guestId: s.staffId, fullName: s.fullName, email: s.email, phone: s.phone, nationalityId: 0, roles: [s.role] };
  }
}
