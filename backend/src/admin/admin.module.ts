import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AdminCatalogService } from './admin-catalog.service';
import { AdminStaffService } from './admin-staff.service';
import { AdminController } from './admin.controller';
import { ReportsService } from './reports.service';

@Module({ imports: [AuthModule], controllers: [AdminController], providers: [AdminCatalogService, AdminStaffService, ReportsService] })
export class AdminModule {}
