import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength, ValidateIf } from 'class-validator';
import { RequestStatus } from '../database/enums';

export const REQUEST_TYPES = ['room-service', 'housekeeping', 'laundry', 'maintenance', 'special-request', 'concierge'] as const;

export class CreateServiceRequestDto {
  @IsString() @MinLength(2) @MaxLength(40) bookingReference!: string;
  @IsIn(REQUEST_TYPES as unknown as string[]) requestType!: string;
  @IsString() @MinLength(3) @MaxLength(2000) description!: string;
}

export class UpdateServiceRequestDto {
  @IsIn(Object.values(RequestStatus)) status!: RequestStatus;
  /** null = unassign */
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsInt() @Min(1) assignedStaffId?: number | null;
}

export class CreateFeedbackDto {
  @IsString() @MinLength(2) @MaxLength(40) bookingReference!: string;
  @IsInt() @Min(1) @Max(5) rating!: number;
  @IsString() @MinLength(1) @MaxLength(3000) comments!: string;
}
