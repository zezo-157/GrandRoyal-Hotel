import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SnakeNamingStrategy } from 'typeorm-naming-strategies';
import { AppConfig, config } from './app.config';
import { ALL_ENTITIES } from './database/entities';
import { DbConstraintsService } from './database/db-constraints.service';
import { HealthController } from './health.controller';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, load: [config] }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (cfg: ConfigService<AppConfig, true>) => ({
        type: 'postgres' as const,
        url: cfg.get('databaseUrl', { infer: true }),
        entities: ALL_ENTITIES,
        namingStrategy: new SnakeNamingStrategy(),
        synchronize: cfg.get('dbSync', { infer: true }),
      }),
    }),
  ],
  controllers: [HealthController],
  providers: [DbConstraintsService],
})
export class AppModule {}
