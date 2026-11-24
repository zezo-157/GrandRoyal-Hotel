import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Booking, Payment } from '../database/entities';
import { config } from '../app.config';
import { MockCheckoutController } from './mock-checkout.controller';
import { MockPaymentProvider } from './mock-payment.provider';
import { PAYMENT_PROVIDER } from './payment-provider';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';

const useMock = config().paymentProvider === 'mock';

@Module({
  imports: [TypeOrmModule.forFeature([Payment, Booking])],
  // To add a real gateway: write a class implementing PaymentProvider and bind it to PAYMENT_PROVIDER here.
  controllers: [PaymentsController, ...(useMock ? [MockCheckoutController] : [])],
  providers: [PaymentsService, MockPaymentProvider, { provide: PAYMENT_PROVIDER, useExisting: MockPaymentProvider }],
  exports: [PaymentsService],
})
export class PaymentsModule {}
