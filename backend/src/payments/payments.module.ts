import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Booking, Payment, Refund } from '../database/entities';
import { config } from '../app.config';
import { MockCheckoutController } from './mock-checkout.controller';
import { MockPaymentProvider } from './mock-payment.provider';
import { PAYMENT_PROVIDER } from './payment-provider';
import { RefundsController } from './refunds.controller';
import { RefundsService } from './refunds.service';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';

const useMock = config().paymentProvider === 'mock';

@Module({
  imports: [TypeOrmModule.forFeature([Payment, Booking, Refund])],
  // To add a real gateway: write a class implementing PaymentProvider and bind it to PAYMENT_PROVIDER here.
  controllers: [PaymentsController, RefundsController, ...(useMock ? [MockCheckoutController] : [])],
  providers: [PaymentsService, RefundsService, MockPaymentProvider, { provide: PAYMENT_PROVIDER, useExisting: MockPaymentProvider }],
  exports: [PaymentsService, RefundsService],
})
export class PaymentsModule {}
