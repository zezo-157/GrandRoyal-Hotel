import 'reflect-metadata';
import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { AppConfig, assertSafeConfig, config } from './app.config';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/http-exception.filter';
import { ResponseInterceptor } from './common/response.interceptor';

async function bootstrap() {
  assertSafeConfig(config());
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();
  // Behind nginx / a load balancer: use the real client IP for rate limiting.
  // TRUST_PROXY=true means 1 proxy in front; a number means that many proxies (e.g. 2 = Netlify proxy + Render).
  const hops = process.env.TRUST_PROXY === 'true' ? 1 : /^\d+$/.test(process.env.TRUST_PROXY ?? '') ? Number(process.env.TRUST_PROXY) : 0;
  if (hops > 0) app.getHttpAdapter().getInstance().set('trust proxy', hops);
  const cfg = app.get<ConfigService<AppConfig, true>>(ConfigService);

  app.setGlobalPrefix('api');
  app.use(helmet());
  app.use(cookieParser());
  // credentials: true + exact origin = the browser may send the HttpOnly refresh cookie.
  app.enableCors({ origin: cfg.get('frontendOrigin', { infer: true }), credentials: true });
  // Rejects unknown fields and wrong types before any controller code runs.
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  app.useGlobalInterceptors(new ResponseInterceptor());
  app.useGlobalFilters(new AllExceptionsFilter());

  const port = cfg.get('port', { infer: true });
  await app.listen(port);
  console.log(`Grand Royal API on http://localhost:${port}/api`);
}
void bootstrap();
