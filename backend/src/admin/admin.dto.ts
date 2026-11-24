import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsEmail, IsIn, IsInt, IsNumber, IsOptional, IsString, Length, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';
import { Role, RoomStatus } from '../database/enums';

const clean = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const cleanEmail = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toLowerCase() : value);
export const EMPLOYMENT = ['Active', 'On Leave', 'Inactive'] as const;
export const STAFF_ROLES = [Role.Admin, Role.Receptionist, Role.Housekeeping, Role.Maintenance, Role.Staff] as const;

export class CreateRoomDto {
  @Transform(clean) @IsString() @Matches(/^[A-Za-z0-9\-]{1,30}$/, { message: 'roomNumber: letters, digits and dashes only' }) roomNumber!: string;
  @IsInt() @Min(0) @Max(100) floor!: number;
  @IsIn(Object.values(RoomStatus)) status!: RoomStatus;
  @IsInt() @Min(1) roomTypeId!: number;
}
export class UpdateRoomDto {
  @IsOptional() @Transform(clean) @IsString() @Matches(/^[A-Za-z0-9\-]{1,30}$/) roomNumber?: string;
  @IsOptional() @IsInt() @Min(0) @Max(100) floor?: number;
  @IsOptional() @IsIn(Object.values(RoomStatus)) status?: RoomStatus;
  @IsOptional() @IsInt() @Min(1) roomTypeId?: number;
  /** Extra: lets an admin bring a deactivated room back. */
  @IsOptional() @IsBoolean() isActive?: boolean;
}
export class PriceDto { @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(1) @Max(1_000_000) basePrice!: number; }

export class CreateStaffDto {
  @Transform(clean) @IsString() @Length(2, 160) fullName!: string;
  @Transform(cleanEmail) @IsEmail() @MaxLength(254) email!: string;
  @Transform(clean) @Matches(/^[+0-9][0-9\s\-()]{6,38}$/, { message: 'phone must be a valid phone number' }) phone!: string;
  @IsIn(STAFF_ROLES as unknown as string[]) role!: string;
  @IsOptional() @Transform(clean) @IsString() @MaxLength(120) position?: string;
  @IsIn(EMPLOYMENT as unknown as string[]) employmentStatus!: string;
}
export class UpdateStaffDto {
  @IsOptional() @Transform(clean) @IsString() @Length(2, 160) fullName?: string;
  @IsOptional() @Transform(cleanEmail) @IsEmail() @MaxLength(254) email?: string;
  @IsOptional() @Transform(clean) @Matches(/^[+0-9][0-9\s\-()]{6,38}$/) phone?: string;
  @IsOptional() @IsIn(STAFF_ROLES as unknown as string[]) role?: string;
  @IsOptional() @Transform(clean) @IsString() @MaxLength(120) position?: string;
  @IsOptional() @IsIn(EMPLOYMENT as unknown as string[]) employmentStatus?: string;
}

export class PolicyDto {
  @Transform(clean) @IsString() @Length(2, 80) policyType!: string;
  @Transform(clean) @IsString() @Length(5, 4000) policyText!: string;
  @IsBoolean() isActive!: boolean;
}
export class UpdatePolicyDto {
  @IsOptional() @Transform(clean) @IsString() @Length(2, 80) policyType?: string;
  @IsOptional() @Transform(clean) @IsString() @Length(5, 4000) policyText?: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class ReportQueryDto {
  @Matches(/^\d{4}-\d{2}-\d{2}$/) from!: string;
  @Matches(/^\d{4}-\d{2}-\d{2}$/) to!: string;
  @IsIn(['occupancy', 'revenue', 'bookings', 'operations']) reportType!: 'occupancy' | 'revenue' | 'bookings' | 'operations';
}
