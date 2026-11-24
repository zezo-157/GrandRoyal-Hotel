import { Module } from '@nestjs/common';
import { HousekeepingModule } from '../housekeeping/housekeeping.module';
import { ReceptionController } from './reception.controller';
import { ReceptionService } from './reception.service';

@Module({ imports: [HousekeepingModule], controllers: [ReceptionController], providers: [ReceptionService] })
export class ReceptionModule {}
