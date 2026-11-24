import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Discount } from '../database/entities';

export interface DiscountCheck { valid: boolean; discountAmount: number; finalAmount: number; discount?: Discount; reason?: string }

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

@Injectable()
export class DiscountsService {
  constructor(@InjectRepository(Discount) private readonly repo: Repository<Discount>) {}

  /** Pure check (nothing is saved). Used by the "Apply code" button AND by booking creation. */
  async check(code: string, amount: number, checkInDate: string): Promise<DiscountCheck> {
    const fail = (reason: string): DiscountCheck => ({ valid: false, discountAmount: 0, finalAmount: round2(amount), reason });
    const discount = await this.repo.createQueryBuilder('d').where('LOWER(d.code) = LOWER(:code)', { code: code.trim() }).getOne();
    if (!discount) return fail('Discount code not found.');
    if (checkInDate < discount.validFrom || checkInDate > discount.validTo) return fail('This code is not valid for the selected dates.');
    const raw = discount.discountType === 'Percentage' ? amount * discount.discountValue / 100 : discount.discountValue;
    const discountAmount = round2(Math.min(Math.max(raw, 0), amount));
    return { valid: true, discountAmount, finalAmount: round2(amount - discountAmount), discount };
  }
}
