import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Matches, Max, Min } from 'class-validator';

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export class AvailabilityQueryDto {
  @IsString() @Matches(DAY, { message: 'checkInDate must be YYYY-MM-DD' }) checkInDate!: string;
  @IsString() @Matches(DAY, { message: 'checkOutDate must be YYYY-MM-DD' }) checkOutDate!: string;
  @Type(() => Number) @IsInt() @Min(1) @Max(10) guestsCount!: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) roomTypeId?: number;
}
