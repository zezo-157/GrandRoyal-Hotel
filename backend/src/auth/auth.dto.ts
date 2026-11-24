import { Transform } from 'class-transformer';
import { IsEmail, IsInt, IsString, Length, Matches, MaxLength, Min, MinLength } from 'class-validator';

const clean = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const cleanEmail = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toLowerCase() : value);

export class RegisterDto {
  @Transform(clean) @IsString() @Length(2, 160) fullName!: string;
  @Transform(cleanEmail) @IsEmail() @MaxLength(254) email!: string;
  @Transform(clean) @Matches(/^[+0-9][0-9\s\-()]{6,38}$/, { message: 'phone must be a valid phone number' }) phone!: string;
  /** 72 = bcrypt's limit. */
  @IsString() @MinLength(10) @MaxLength(72) password!: string;
  @IsInt() @Min(1) nationalityId!: number;
}

export class LoginDto {
  @Transform(cleanEmail) @IsEmail() @MaxLength(254) email!: string;
  @IsString() @MaxLength(200) password!: string;
}

export class ForgotPasswordDto {
  @Transform(cleanEmail) @IsEmail() @MaxLength(254) email!: string;
}

export class ChangePasswordDto {
  @IsString() @MaxLength(200) currentPassword!: string;
  @IsString() @MinLength(10) @MaxLength(72) newPassword!: string;
}

export class ResetPasswordDto {
  @IsString() @Length(20, 200) token!: string;
  @IsString() @MinLength(10) @MaxLength(72) newPassword!: string;
}
