import { Controller, Get } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Public } from '../auth/decorators';
import { HotelPolicy, Nationality } from '../database/entities';

/** Small public lists the forms need (registration dropdown, policies page, chatbot). */
@Public()
@Controller()
export class LookupsController {
  constructor(
    @InjectRepository(Nationality) private readonly nationalities: Repository<Nationality>,
    @InjectRepository(HotelPolicy) private readonly policies: Repository<HotelPolicy>,
  ) {}

  @Get('nationalities')
  nationalityList() { return this.nationalities.find({ order: { countryName: 'ASC' } }); }

  /** Guests only ever see ACTIVE policies. Admins see all through /admin/policies (later step). */
  @Get('policies')
  policyList() { return this.policies.find({ where: { isActive: true }, order: { policyId: 'ASC' } }); }
}
