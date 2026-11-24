import { Module } from '@nestjs/common';
import { HousekeepingModule } from '../housekeeping/housekeeping.module';
import { MaintenanceController } from './maintenance.controller';
import { MaintenanceService } from './maintenance.service';

@Module({ imports: [HousekeepingModule], controllers: [MaintenanceController], providers: [MaintenanceService] })
export class MaintenanceModule {}
