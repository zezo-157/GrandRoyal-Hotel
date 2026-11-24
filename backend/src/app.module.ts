import { join } from 'node:path';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SnakeNamingStrategy } from 'typeorm-naming-strategies';
import { AppConfig, config } from './app.config';
import { ALL_ENTITIES } from './database/entities';
import { DbConstraintsService } from './database/db-constraints.service';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { ScheduleModule } from '@nestjs/schedule';
import { BookingsModule } from './bookings/bookings.module';
import { DiscountsModule } from './discounts/discounts.module';
import { ReceptionModule } from './reception/reception.module';
import { GuestServicesModule } from './guest-services/guest-services.module';
import { HousekeepingModule } from './housekeeping/housekeeping.module';
import { MaintenanceModule } from './maintenance/maintenance.module';
import { PaymentsModule } from './payments/payments.module';
import { AdminModule } from './admin/admin.module';
import { ChatbotModule } from './chatbot/chatbot.module';
import { MailModule } from './mail/mail.service';
import { AuthModule } from './auth/auth.module';
import { ContactModule } from './contact/contact.module';
import { LookupsModule } from './lookups/lookups.module';
import { RoomsModule } from './rooms/rooms.module';
import { HealthController } from './health.controller';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, load: [config] }),
    // Default limit for every route: 120 requests/minute per IP. Login/register are stricter (see auth.controller).
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }]),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (cfg: ConfigService<AppConfig, true>) => ({
        type: 'postgres' as const,
        url: cfg.get('databaseUrl', { infer: true }),
        ssl: cfg.get('dbSsl', { infer: true }),
        entities: ALL_ENTITIES,
        namingStrategy: new SnakeNamingStrategy(),
        synchronize: cfg.get('dbSync', { infer: true }),
        // Production (DB_SYNC=false): schema changes come only from migration files, applied on start.
        migrations: [join(__dirname, 'database', 'migrations', '*.js')],
        migrationsRun: !cfg.get('dbSync', { infer: true }),
      }),
    }),
    ScheduleModule.forRoot(),
    AuthModule,
    RoomsModule,
    LookupsModule,
    ContactModule,
    DiscountsModule,
    BookingsModule,
    PaymentsModule,
    ReceptionModule,
    HousekeepingModule,
    MaintenanceModule,
    GuestServicesModule,
    AdminModule,
    MailModule,
    ChatbotModule,
  ],
  controllers: [HealthController],
  providers: [DbConstraintsService, { provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
