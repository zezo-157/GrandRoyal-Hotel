import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppConfig } from '../app.config';
import { Guest, Nationality, PasswordResetToken, RefreshToken, Staff } from '../database/entities';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './jwt-auth.guard';
import { RolesGuard } from './roles.guard';
import { TokenService } from './token.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Guest, Staff, Nationality, RefreshToken, PasswordResetToken]),
    JwtModule.registerAsync({
      global: true,
      inject: [ConfigService],
      useFactory: (cfg: ConfigService<AppConfig, true>) => ({ secret: cfg.get('jwtAccessSecret', { infer: true }) }),
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService, TokenService,
    // Order matters: first "who are you?", then "are you allowed?". Both run on every route.
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
  exports: [TokenService],
})
export class AuthModule {}
