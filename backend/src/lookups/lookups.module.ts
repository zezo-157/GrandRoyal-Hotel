import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HotelPolicy, Nationality } from '../database/entities';
import { LookupsController } from './lookups.controller';

@Module({ imports: [TypeOrmModule.forFeature([Nationality, HotelPolicy])], controllers: [LookupsController] })
export class LookupsModule {}
