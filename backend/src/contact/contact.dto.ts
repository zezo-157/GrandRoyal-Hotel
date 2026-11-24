import { Transform } from 'class-transformer';
import { IsEmail, IsIn, IsOptional, IsString, Length, MaxLength } from 'class-validator';

const clean = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export const CONTACT_SUBJECTS = ['reservation', 'room', 'event', 'feedback', 'other'] as const;

export class ContactMessageDto {
  @Transform(clean) @IsString() @Length(2, 120) fullName!: string;
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value)) @IsEmail() @MaxLength(254) email!: string;
  @IsOptional() @Transform(clean) @IsString() @MaxLength(40) phone?: string;
  @IsIn(CONTACT_SUBJECTS) subject!: (typeof CONTACT_SUBJECTS)[number];
  @Transform(clean) @IsString() @Length(5, 5000) message!: string;
}
