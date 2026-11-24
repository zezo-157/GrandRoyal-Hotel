# Grand Royal Hotel — Backend (NestJS + PostgreSQL + TypeORM)

API contract: `../docs/backend-handoff/openapi.yaml`. Frontend: `../` (Angular).

## Run
```bash
docker compose up -d        # PostgreSQL on :5432 (or use your own and edit .env)
cp .env.example .env
npm install
npm run seed                # demo data; every account's password is Password123!
npm run start:dev           # http://localhost:3000/api
```
Demo accounts: `admin@x.com`, `reception@x.com`, `housekeeping@x.com`, `maintenance@x.com`, `guest@x.com`. Discount code: `WELCOME10`.

## Auth (done)
- `POST /auth/register|login|refresh|logout|forgot-password`, plus `GET /auth/me`.
- Access token (15 min) lives in browser memory. Refresh token is an HttpOnly cookie `grh_refresh`, rotated on every use.
- Every route is private by default; mark public ones with `@Public()`, restrict by role with `@Roles(Role.Admin)`.
- Check it: start the API with `AUTH_RATE_LIMIT=1000`, then `npm run test:auth`.

## Public catalogue (done)
- `GET /rooms`, `/room-types`, `/rooms/availability`, `/nationalities`, `/policies`, `POST /contact/messages` (no login).
- Availability = active room, not in Maintenance, big enough, no overlapping Pending/Confirmed/CheckedIn booking. The database itself also refuses overlapping bookings.
- Check it: `npm run test:catalog` (API running, seeded DB).

## Bookings, discounts, payments (done)
- `POST /bookings` (guest, or Admin/Receptionist for a walk-in guest), `GET /bookings/me`, `GET /bookings/:id`, `GET /bookings/by-reference/:ref`, `GET /admin/bookings`.
- The price is always computed on the server (nights x room price - discount). Two people cannot take the same room: the database itself rejects overlapping dates (409 `ROOM_UNAVAILABLE`).
- `POST /discounts/validate`, `POST /payments`, `POST /payments/:id/verify`. A booking becomes `Confirmed` only after the payment is verified.
- Payments use a provider interface. `PAYMENT_PROVIDER=mock` (default) shows a fake checkout page with Pay/Fail buttons; the server refuses to start in production with it. Add a real gateway by implementing `PaymentProvider`.
- An unpaid `Pending` booking releases its room after `PENDING_HOLD_MINUTES` (default 30); checked every minute.
- Check it: API running with `AUTH_RATE_LIMIT=1000`, then `npm run test:booking` (takes ~1.5 min because it waits for the expiry job).

## Cancel, modify, refunds (done)
- `GET /bookings/:id/cancellation-quote`, `POST /bookings/:id/cancel`, `PATCH /bookings/:id`, `GET /refunds/:id`.
- Policy: an unpaid booking cancels free. A paid one cancels free until 2 days before check-in; later, the first night is charged. The refund = what was paid - fee (refunds are issued through the payment provider; the mock one succeeds instantly).
- Modify: an unpaid booking can change dates/room/guests (re-priced, new checkout link). A paid booking can change to the same or a cheaper stay (the difference is refunded). A more expensive change is refused (422) - cancel and rebook.
- If a guest pays at the gateway after the hold already expired, the payment is refunded automatically.
- Check it: API running with `AUTH_RATE_LIMIT=1000`, then `npm run test:changes`.

## Reception: check-in, check-out, invoices (done)
- `POST /reception/bookings/:id/check-in` (Receptionist/Admin): booking must be paid (`Confirmed`), today must be within the stay, and the room must be ready (not Occupied / Cleaning / Maintenance). Saves the ID document reference (never returned by any endpoint) and the guest's verified nationality; room becomes `Occupied`.
- `GET /reception/bookings/:id/checkout-preview`, `POST /reception/bookings/:id/check-out`: creates the one invoice, room becomes `Cleaning`, and a cleaning task is auto-assigned to the housekeeper with the fewest open tasks.
- Prices include 14% tax: invoice total = what the guest paid; subtotal/tax are the split of it.
- `GET /invoices/by-booking/:bookingId` (owner or staff), `GET /admin/invoices`.
- Check it: API running with `AUTH_RATE_LIMIT=1000`, then `npm run test:reception`.

## Housekeeping & maintenance (done)
- Cleaning: `GET /housekeeping/tasks/me`, `POST /housekeeping/tasks` (Admin/Receptionist assign), `POST /housekeeping/tasks/:id/complete {inspectionPassed}`. Passed = room `Available` (unless it is under repair); failed = the room stays `Cleaning` and the same person gets a new task.
- Maintenance: `POST /maintenance/issues` (any staff; priority Low/Medium/High; room goes to `Maintenance`, unless a guest is in it), `GET /maintenance/issues/me`, `GET /admin/maintenance/issues` (Admin/Maintenance), `PATCH /maintenance/issues/:id`.
- Issue flow: Open -> Assigned -> InProgress -> Resolved -> Closed (no going back). When the last open issue on a room is Resolved, the room goes to `Cleaning` and a cleaning task is auto-assigned.
- Check it: API running with `AUTH_RATE_LIMIT=1000`, then `npm run test:staffops`.

## Guest services & feedback (done)
- Service requests: `POST /service-requests` (guest, for their own Confirmed/CheckedIn stay; types room-service, housekeeping, laundry, maintenance, special-request, concierge; max 10 open per stay), `GET /service-requests/me`, `GET /service-requests/assigned-to-me` (staff), `GET /admin/service-requests` (Admin/Receptionist), `PATCH /service-requests/:id`.
- Update rules: Admin/Receptionist assign and set any status (including Cancelled). The assigned staff member can only move their own request forward (InProgress, Completed). Completed/Cancelled are final.
- Feedback: `POST /feedback` - only the guest of a CheckedOut stay, one review per stay (rating 1-5). Extra: `GET /admin/feedback`.
- Limits: guests can send 10 requests/reviews per minute (`WRITE_RATE_LIMIT`).
- Check it: API running with `AUTH_RATE_LIMIT=1000 WRITE_RATE_LIMIT=1000`, then `npm run test:services`.

## Admin (done)
- Rooms (Admin): `GET/POST /admin/rooms`, `PATCH /admin/rooms/:id`, `DELETE /admin/rooms/:id` (204, soft: room is deactivated and hidden from the public list). A room with current/upcoming bookings cannot change type or be deactivated (`ROOM_HAS_BOOKINGS`); `Occupied` is only set by check-in.
- Prices: `PATCH /admin/room-types/:id/price` (existing bookings keep the price they were made at).
- Staff: `GET /admin/staff` (Admin/Receptionist/Maintenance), `POST /admin/staff` (Admin; returns a one-time `temporaryPassword`), `PATCH /admin/staff/:id`, extra `POST /admin/staff/:id/reset-password`. Deactivating or changing a role ends that person's sessions. An admin cannot demote themselves and the last admin cannot be removed.
- Policies: `GET/POST /admin/policies`, `PATCH /admin/policies/:id` (inactive ones are hidden from the public `/policies`).
- Reports: `GET /admin/reports?from&to&reportType=occupancy|revenue|bookings|operations` (max 366 days). Every report returns the full `summary` (revenue net of refunds, average occupancy, booking count, cleaning completion rate) plus daily `rows` (bookings: one row per booking).
- Extras: `GET /admin/contact-messages` (Admin/Receptionist), `POST /auth/change-password` (any logged-in user; ends all their sessions).
- Check it: API running with `AUTH_RATE_LIMIT=1000`, then `npm run test:admin`.

## Forgot / reset password (done)
- `POST /auth/forgot-password {email}` always answers 202 (never reveals if the email exists). For a real active account it emails a single-use link `FRONTEND_ORIGIN/reset-password?token=...` valid `RESET_TOKEN_MINUTES` (30). Only a hash of the token is stored.
- `POST /auth/reset-password {token, newPassword}` -> 204. Token works once, expires, kills the account's other pending tokens and ends all its sessions.
- Email goes out through SMTP (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`). With no `SMTP_HOST` (dev) the link is printed in the API log; production refuses to start without it.
- Check it: API running with `AUTH_RATE_LIMIT=1000` and its log in `/tmp/api.log`, then `npm run test:reset`.

## Production (done, except a real payment gateway)
- Schema: with `DB_SYNC=false` the API applies migration files from `src/database/migrations` on start (`InitialSchema` = the whole schema). Change an entity -> add a new migration file; never use `DB_SYNC=true` in production.
- Docker: `Dockerfile` (small image, non-root, health check on `/api/health`) and `docker-compose.prod.yml` (db + api). Steps: copy `.env.example` to `.env`, set real secrets, then `docker compose -f docker-compose.prod.yml up -d --build`.
- First admin: `npm run create-admin` (or the `docker compose run` line at the top of the compose file) with `ADMIN_EMAIL` and `ADMIN_PASSWORD`. Demo accounts from `npm run seed` are for development only.
- `TRUST_PROXY=true` when behind nginx/Caddy so rate limits use the real client IP. The API shuts down gracefully.
- The API refuses to start in production with demo secrets, no HTTPS cookies, no SMTP, `DB_SYNC=true`, or `PAYMENT_PROVIDER=mock`.
- Still needed before real money: a real `PaymentProvider` (implement `createCheckout`, `verify`, `refund` in `src/payments/payment-provider.ts`; Paymob/Stripe/etc. need the owner's merchant keys).

## Royal, the AI concierge (done)
- `POST /chatbot/messages {conversationId?, messageText}` (open to visitors; 20/min per IP via `CHAT_RATE_LIMIT`). Reply: `{conversationId, message}`. Anonymous visitors get an HttpOnly cookie `grh_chat` that owns their conversation; nobody can read or continue another person's conversation.
- Model: any OpenAI-compatible server. Set `LLM_BASE_URL`, `LLM_MODEL` (and `LLM_API_KEY` in `.env`, never in code or chat). The model must support tool calling. Empty = Royal answers with a polite "contact the front desk" message.
- Persona: `src/chatbot/persona.ts` (luxury concierge tone, answers in the guest's language, only facts from tools, never reveals other guests' data).
- Tools (`chatbot.tools.ts`), always run as the signed-in caller (the model cannot pick whose data it reads): room types, policies, availability, my bookings, cancellation terms (read only), create booking (held unpaid; guest pays on the website), service request / problem report for an active stay. Royal cannot cancel, modify, refund or take payment.
- Limits: 20 history messages sent, 4 tool rounds per message, 1000 chars per message, 300 messages per conversation; any model/network error returns the fallback reply.
- Check it (fake model, no internet): API running with `LLM_BASE_URL=http://localhost:4999 LLM_MODEL=fake AUTH_RATE_LIMIT=1000 WRITE_RATE_LIMIT=1000 CHAT_RATE_LIMIT=1000`, then `npm run test:chatbot`.

## All checks (run on a real PostgreSQL)
`npm run test:auth` (default limits) then, with the API started as `AUTH_RATE_LIMIT=1000 WRITE_RATE_LIMIT=1000 CHAT_RATE_LIMIT=1000`: `test:catalog`, `test:booking` (about 100 s: waits for the expiry job), `test:changes`, `test:reception`, `test:staffops`, `test:services`, `test:admin`, `test:reset` (needs no SMTP and the log at `/tmp/api.log`), `test:chatbot` (needs `LLM_BASE_URL=http://localhost:4999 LLM_MODEL=fake`). Last full run: all passed (31, 40, 63, 42, 35, 48, 40, 63, 15, 30).

## Layout
- `src/database/entities.ts` — all tables as classes. `db-constraints.service.ts` — rules like "no overlapping bookings".
- `src/common/` — `{data}` response wrapper and error format shared by every endpoint.
- Each feature (auth, rooms, bookings, ...) gets its own folder under `src/`.
