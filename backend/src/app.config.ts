/** Reads settings from environment variables (.env). One place, typed, with safe defaults for local dev. */
export const config = () => ({
  port: Number(process.env.PORT ?? 3000),
  databaseUrl: process.env.DATABASE_URL ?? 'postgresql://hotel:hotel@localhost:5432/hotel',
  dbSync: process.env.DB_SYNC !== 'false',
  // Managed Postgres (Neon, Supabase, ...) requires TLS.
  dbSsl: process.env.DB_SSL === 'true',
  // Free public demo: allows the fake payment page and a missing SMTP server in production (loud warnings, never silent).
  demoMode: process.env.DEMO_MODE === 'true',
  frontendOrigin: process.env.FRONTEND_ORIGIN ?? 'http://localhost:4200',
  jwtAccessSecret: process.env.JWT_ACCESS_SECRET ?? 'dev-only-access-secret-change-me-please-32chars',
  accessTtlSeconds: Number(process.env.ACCESS_TOKEN_TTL_SECONDS ?? 900),
  refreshTtlDays: Number(process.env.REFRESH_TOKEN_TTL_DAYS ?? 7),
  cookieSecure: process.env.COOKIE_SECURE === 'true',
  currency: process.env.CURRENCY ?? 'EGP',
  hotelTimezone: process.env.HOTEL_TIMEZONE ?? 'Africa/Cairo',
  publicApiUrl: process.env.PUBLIC_API_URL ?? `http://localhost:${process.env.PORT ?? 3000}/api`,
  paymentProvider: process.env.PAYMENT_PROVIDER ?? 'mock',
  paymentSigningSecret: process.env.PAYMENT_SIGNING_SECRET ?? 'dev-only-payment-signing-secret-change-me',
  pendingHoldMinutes: Number(process.env.PENDING_HOLD_MINUTES ?? 30),
  smtpHost: process.env.SMTP_HOST ?? '',
  smtpPort: Number(process.env.SMTP_PORT ?? 587),
  smtpUser: process.env.SMTP_USER ?? '',
  smtpPass: process.env.SMTP_PASS ?? '',
  mailFrom: process.env.MAIL_FROM ?? 'Grand Royal Hotel <no-reply@grandroyal.local>',
  resetTokenMinutes: Number(process.env.RESET_TOKEN_MINUTES ?? 30),
  // Royal chatbot: any OpenAI-compatible server. Empty LLM_BASE_URL = chatbot answers with a polite fallback.
  llmBaseUrl: process.env.LLM_BASE_URL ?? '',
  llmApiKey: process.env.LLM_API_KEY ?? '',
  llmModel: process.env.LLM_MODEL ?? '',
  llmTimeoutMs: Number(process.env.LLM_TIMEOUT_MS ?? 25000),
  taxRate: Number(process.env.TAX_RATE ?? 0.14),
});
export type AppConfig = ReturnType<typeof config>;

/** Refuses to start in production with unsafe defaults (demo secrets, insecure cookies, fake payments). */
export function assertSafeConfig(c: AppConfig): void {
  if (process.env.NODE_ENV !== 'production') return;
  const problems: string[] = [];
  if (c.jwtAccessSecret.startsWith('dev-only') || c.jwtAccessSecret.length < 32) problems.push('JWT_ACCESS_SECRET must be a random string of 32+ characters');
  if (c.paymentSigningSecret.startsWith('dev-only')) problems.push('PAYMENT_SIGNING_SECRET must be set');
  if (!c.cookieSecure) problems.push('COOKIE_SECURE must be true (HTTPS)');
  if (c.dbSync) problems.push('DB_SYNC must be false (use migrations)');
  if (c.demoMode) {
    console.warn('WARNING: DEMO_MODE=true. Fake payments' + (c.smtpHost ? '' : ' and no email sending') + ' are allowed. Never use this for a real hotel.');
  } else {
    if (c.paymentProvider === 'mock') problems.push('PAYMENT_PROVIDER=mock is for testing only (or set DEMO_MODE=true for a public demo)');
    if (!c.smtpHost) problems.push('SMTP_HOST must be set (password reset emails)');
  }
  if (problems.length) throw new Error('Unsafe production configuration:\n - ' + problems.join('\n - '));
}
