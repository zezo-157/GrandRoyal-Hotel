/** Reads settings from environment variables (.env). One place, typed, with safe defaults for local dev. */
export const config = () => ({
  port: Number(process.env.PORT ?? 3000),
  databaseUrl: process.env.DATABASE_URL ?? 'postgresql://hotel:hotel@localhost:5432/hotel',
  dbSync: process.env.DB_SYNC !== 'false',
  frontendOrigin: process.env.FRONTEND_ORIGIN ?? 'http://localhost:4200',
  jwtAccessSecret: process.env.JWT_ACCESS_SECRET ?? 'dev-only-access-secret-change-me-please-32chars',
  accessTtlSeconds: Number(process.env.ACCESS_TOKEN_TTL_SECONDS ?? 900),
  refreshTtlDays: Number(process.env.REFRESH_TOKEN_TTL_DAYS ?? 7),
  cookieSecure: process.env.COOKIE_SECURE === 'true',
  currency: process.env.CURRENCY ?? 'EGP',
  hotelTimezone: process.env.HOTEL_TIMEZONE ?? 'Africa/Cairo',
  taxRate: Number(process.env.TAX_RATE ?? 0.14),
});
export type AppConfig = ReturnType<typeof config>;
