> **Update:** the Node.js backend now lives in `backend/` (NestJS + PostgreSQL) and the frontend has been run against it end to end: auth with password reset, bookings and payments, reception, housekeeping, maintenance, guest services, admin, and the Royal AI concierge. See `backend/README.md`.

# Delivery status — Grand Royal Hotel Frontend

**Status: GitHub-ready source package / not yet production-verified.**

## Included
- Angular 20 frontend with 28 page templates and 28 page components.
- Angular Router configuration and shared visual stylesheet.
- Client-side domain models and proposed typed API request/response contracts.
- `HotelApiService` for the proposed Node.js REST API.
- Backend handoff documentation: OpenAPI 3.0.3 (49 paths / 71 schemas), PostgreSQL starter DDL for 17 ERD entities, and mapping of the 11 sequence workflows.
- Arabic README, frontend audit, requirements traceability matrix, and backend handoff start guide.
- Corrected `src/index.html` doctype, added production environment replacement (`/api` behind a reverse proxy), and configured GitHub `.gitignore` to exclude generated/dependency folders.

## Checks completed in this packaging environment
- ZIP/source structure inspected.
- All 28 HTML templates passed Python HTML parser checks.
- No duplicate HTML `id` attributes found within individual templates.
- Internal Angular router links checked against the route table (root `/` resolves to the empty path).
- OpenAPI YAML parsed successfully with duplicate-key detection: version 3.0.3, 49 paths, 71 schemas, and no missing component references.
- `src/index.html` doctype corrected to `<!doctype html>`.
- Added dependency-free `npm run check:static` for route/template/package structure checks.
- TypeScript syntax parsing: 43 source files, zero syntax diagnostics.
- Strict TypeScript semantic pass using temporary Angular/RxJS declaration stubs: passed; this is not a substitute for the actual Angular compiler/build.
- Admin booking creation now calls availability, booking, and payment-session API methods; room and staff list/create/update/deactivation now use API methods. The admin dashboard summary cards load room, booking, staff, service-request, and revenue-report data from the API. Homepage availability search carries dates/guest count into the booking page; public room catalog prices/capacities load from room-type API data; guest dashboard profile, reservations, and counts load from the authenticated API; housekeeping task assignment, contact messages, and password-reset requests are wired to documented endpoints. Service-request create/list and feedback submission now call the API client. Added API-backed login/register/password-reset calls, nationality lookup, in-memory access-token interceptor, HttpOnly refresh-cookie session restoration in route guards, role-based route protection, and safe returnUrl handling for booking login/register redirects.

## Checks not completed
- `npm ci` did not complete because the npm registry connection timed out in this environment.
- Consequently, `ng build` / `npm run build` was **not** successfully executed here.
- No browser-based end-to-end run or full visual regression test was completed.

## Functional limitations (must remain explicit)
- This repository contains no Node.js backend, database instance, authentication provider, payment gateway, or identity verification service.
- Guest booking creation now calls availability, booking, optional discount, and payment-session API methods; booking creation respects `paymentRequired` and avoids duplicate payment sessions; modification responses can return an additional-payment checkout URL; payment confirmation remains server/webhook controlled. Modification and cancellation call their server endpoints for server-backed bookings (including a cancellation quote); legacy local demo records retain a browser-only fallback. Guest history/details now load through API methods. Admin booking creation now uses availability, booking, and payment-session API methods; room and staff lists/forms now call the admin API for list/create/update/deactivation. Guest service requests and feedback submit through API methods; guest/admin request tables load from their corresponding API methods. Staff dashboard loads assigned cleaning tasks, assigned service requests, and personal maintenance issues; the admin overview tables and receptionist metrics load live API data. Guest dashboard profile/reservations and booking payment details load from API.
- The typed API service and OpenAPI contract are integration scaffolding; the Node.js backend does not exist in this repository and no live API integration could be exercised here. The current frontend calls documented API methods for login/register/password reset and cookie-based session restoration, contact messages, nationality and room-type lookups, guest/admin booking create/list/details/modify/cancel/payment verification, guest profile/reservations, reception, invoice listing/lookup, policies, room/staff administration, admin reports, housekeeping assignment/completion, staff-assigned service requests, maintenance, feedback, and chatbot. The actual server responses, authorization, and business rules still require integration testing. The route guards are client-side UX controls only; backend authorization remains mandatory. The access token remains in memory; route guards attempt to restore it through the HttpOnly refresh-cookie endpoint. Backend must set/rotate/revoke that cookie, enable credentialed CORS for the exact frontend origin, and enforce role/ownership checks.
- Some shared page interactions still use DOM APIs in `PageBase`; the forms have not all been migrated to Angular Reactive Forms. Room/staff listing, create/update, deactivation, room status updates, room-type base-price updates, report filters/results, and invoice lookup call their API methods; backend must validate permitted status transitions, report values, and invoice ownership. Housekeeping task assignment/listing/completion, staff-assigned service requests, employee maintenance reporting, and admin service-request/maintenance-issue updates now call API methods; the backend must enforce inspection and room-status rules. Reception check-in/check-out now call the API workflow but require the backend to enforce identity, booking, and financial rules.
- The REST paths and some enum values are proposed implementation details and must be agreed with the backend developer.

## Required before production deployment
1. On the developer machine, run `npm ci` and `npm run build`; resolve any build errors.
2. Agree and freeze the API contract with the Node.js developer.
3. Run end-to-end integration against the Node.js API, validate every response/permission rule, and remove legacy Demo fallback behavior from production deployment paths.
4. Implement authentication, authorization, booking/payment/refund, reception, housekeeping, maintenance, and admin workflows server-side.
5. Complete Angular form/state refactoring, automated tests, responsive/accessibility checks, and browser-based workflow testing.
