import { Module } from '@nestjs/common';
import { GuestServicesController } from './guest-services.controller';
import { GuestServicesService } from './guest-services.service';

@Module({ controllers: [GuestServicesController], providers: [GuestServicesService], exports: [GuestServicesService] })
export class GuestServicesModule {}
