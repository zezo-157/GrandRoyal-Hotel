import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { IsNumber, IsString, Matches, MaxLength, Min, MinLength } from 'class-validator';
import { DiscountsService } from './discounts.service';

class ValidateDiscountDto {
  @IsString() @MinLength(1) @MaxLength(80) code!: string;
  @IsNumber() @Min(0) bookingAmount!: number;
  @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/) checkInDate!: string;
}

@Controller('discounts')
export class DiscountsController {
  constructor(private readonly discounts: DiscountsService) {}

  /** Login required (global guard). Throttled so nobody can brute-force codes. */
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post('validate') @HttpCode(200)
  validate(@Body() dto: ValidateDiscountDto) {
    return this.discounts.check(dto.code, dto.bookingAmount, dto.checkInDate);
  }
}
