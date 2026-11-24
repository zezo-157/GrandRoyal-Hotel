import { IsInt, IsString, Matches, MaxLength, Min, MinLength } from 'class-validator';

export class CheckInDto {
  /** Passport / national ID number (letters, digits, dashes, spaces). */
  @IsString() @MinLength(4) @MaxLength(80) @Matches(/^[A-Za-z0-9 \-\/]+$/, { message: 'guestIdDocumentReference may contain letters, digits, spaces and dashes only' })
  guestIdDocumentReference!: string;
  @IsInt() @Min(1) nationalityId!: number;
}
