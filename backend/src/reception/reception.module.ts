import { Module } from '@nestjs/common';
import { PaymentsModule } from '../payments/payments.module';
import { ReceptionController } from './reception.controller';
import { ReceptionService } from './reception.service';

@Module({ imports: [PaymentsModule], controllers: [ReceptionController], providers: [ReceptionService] })
export class ReceptionModule {}
