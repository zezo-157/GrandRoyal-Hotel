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

## Layout
- `src/database/entities.ts` — all tables as classes. `db-constraints.service.ts` — rules like "no overlapping bookings".
- `src/common/` — `{data}` response wrapper and error format shared by every endpoint.
- Each feature (auth, rooms, bookings, ...) gets its own folder under `src/`.
