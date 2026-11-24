import { Type } from 'class-transformer';
import { IsEmail, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export class CreateBookingDto {
  @IsInt() @Min(1) roomId!: number;
  @IsString() @Matches(DAY, { message: 'checkInDate must be YYYY-MM-DD' }) checkInDate!: string;
  @IsString() @Matches(DAY, { message: 'checkOutDate must be YYYY-MM-DD' }) checkOutDate!: string;
  @Type(() => Number) @IsInt() @Min(1) @Max(10) guestsCount!: number;
  /** Sent by the booking form but ignored for rooms (we book the exact roomId). */
  @IsOptional() @IsInt() @Min(1) roomTypeId?: number;
  // Guests are identified by their login. These only matter when staff book for a walk-in guest.
  @IsOptional() @IsString() @MinLength(2) @MaxLength(160) fullName?: string;
  @IsOptional() @IsEmail() @MaxLength(254) email?: string;
  @IsOptional() @IsString() @MinLength(5) @MaxLength(40) phone?: string;
  @IsOptional() @IsInt() @Min(1) nationalityId?: number;
  @IsOptional() @IsString() @MaxLength(80) discountCode?: string;
  @IsOptional() @IsString() @MaxLength(1000) specialRequests?: string;
}

export class ModifyBookingDto {
  @IsString() @Matches(DAY, { message: 'checkInDate must be YYYY-MM-DD' }) checkInDate!: string;
  @IsString() @Matches(DAY, { message: 'checkOutDate must be YYYY-MM-DD' }) checkOutDate!: string;
  @Type(() => Number) @IsInt() @Min(1) @Max(10) guestsCount!: number;
  @IsOptional() @IsInt() @Min(1) roomId?: number;
}

export class CancelBookingDto {
  @IsString() @MinLength(2) @MaxLength(200) reason!: string;
  @IsOptional() @IsString() @MaxLength(1000) additionalDetails?: string;
}
