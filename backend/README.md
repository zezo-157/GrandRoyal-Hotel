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

## Layout
- `src/database/entities.ts` — all tables as classes. `db-constraints.service.ts` — rules like "no overlapping bookings".
- `src/common/` — `{data}` response wrapper and error format shared by every endpoint.
- Each feature (auth, rooms, bookings, ...) gets its own folder under `src/`.
