# Sequence Diagram → REST workflow mapping

The workflow names and required outcomes below follow the supplied Sequence Diagrams. HTTP route names are the proposed implementation contract in `openapi.yaml`.

## 1. Register & Login
- Guest submits registration/login credentials.
- API: `POST /auth/register`, `POST /auth/login`.
- Return authenticated user profile + short-lived access token; set a rotating refresh token in a `Secure; HttpOnly` cookie (never return it in JSON). `POST /auth/refresh` rotates the cookie; `POST /auth/logout` revokes and clears it. Store password hash server-side only.

## 2. Search Room & Book a Room
1. Search dates, guest count and room criteria: `GET /rooms/availability`.
2. Display matching rooms and prices.
3. Submit booking: `POST /bookings`; server rechecks inventory atomically and returns booking + `paymentRequired` + optional existing `paymentCheckoutUrl`.
4. If discount supplied, validate on server (`POST /discounts/validate`) and apply to the booking quote.
5. If payment is required and no checkout session was already returned, create payment checkout (`POST /payments`) and verify with provider (`POST /payments/{paymentId}/verify` or signed provider webhook).
6. Confirm booking only after successful verified payment.
7. If unavailable, return conflict so guest chooses another room. Payment failure must follow hotel policy and must not produce a confirmed booking.

## 3. Modify Booking
1. Retrieve booking by the reference shown to the guest: `GET /bookings/by-reference/{reference}`; the server returns the numeric bookingId after ownership checks.
2. Submit new dates/preferences: `PATCH /bookings/{bookingId}`.
3. Backend checks availability and recalculates amount.
4. If additional payment is required, return `paymentRequired: true` and a `paymentCheckoutUrl`; create/verify payment before committing the change.
5. If unavailable or payment fails, original booking remains unchanged.

## 4. Cancel Booking & Refund
1. Resolve the selected reference with `GET /bookings/by-reference/{reference}`, then retrieve cancellation terms with `GET /bookings/{bookingId}/cancellation-quote`.
2. Guest confirms: `POST /bookings/{bookingId}/cancel`.
3. Mark booking Cancelled; create refund only if eligible.
4. Process refund with provider and expose its independent status (`GET /refunds/{refundId}`).
5. Never present cancellation as proof that money has been returned.

## 5. View Booking History
- `GET /bookings/me` returns only the authenticated guest's bookings, with room/guest and payment summary relations needed by the guest dashboard/details.
- `GET /bookings/by-reference/{reference}` resolves a human-readable reference only after server-side ownership or staff-role validation.
- `GET /service-requests/me` returns only the authenticated guest's requests.
- Optional details: `GET /bookings/{bookingId}` with server-side ownership check.

## 6. Chatbot: FAQs, Recommendations & Policies
- `GET /policies` for policy information.
- `GET /rooms` or `GET /rooms/availability` for room facts/recommendations.
- `POST /chatbot/messages` accepts optional conversationId + messageText; server stores conversation/message and returns answer.

## 7. Receptionist: Check-in
1. Search booking by reference/ID using staff-authorized booking lookup.
2. Verify guest identity and record nationality.
3. `POST /reception/bookings/{bookingId}/check-in`.
4. Invalid booking or failed identity verification must not change booking status.

## 8. Receptionist: Check-out & Generate Invoice
1. Retrieve stay/charges: `GET /reception/bookings/{bookingId}/checkout-preview`.
2. Receptionist confirms: `POST /reception/bookings/{bookingId}/check-out`.
3. Backend calculates subtotal/tax/total, creates one invoice (unique booking_id), marks booking CheckedOut, and returns invoice.
4. Retrieve later: `GET /invoices/by-booking/{bookingId}`.
5. Authorized Admin/Reception finance views may list issued invoices with their booking/guest/payment summary via `GET /admin/invoices`.

## 9. Housekeeping: Cleaning Tasks & Room Status
1. Get assigned tasks: `GET /housekeeping/tasks/me`; get staff-assigned guest requests via `GET /service-requests/assigned-to-me`; get maintenance issues assigned to or reported by the staff member via `GET /maintenance/issues/me`.
2. Staff may update the status of an assigned service request with `PATCH /service-requests/{requestId}`; backend must verify the current staff assignment.
3. Complete selected task: `POST /housekeeping/tasks/{taskId}/complete` with inspectionPassed.
4. Only mark room Available after cleaning is completed and required inspection passes.

## 10. Housekeeping: Report Maintenance Issue
1. Submit room + description + priority (+ optional staff): `POST /maintenance/issues`.
2. Record issue against room and set room status to Maintenance.
3. Staff assignment may be immediate or later.
4. Admin can inspect all issues via `GET /admin/maintenance/issues`; staff can retrieve their own assigned/reported issues via `GET /maintenance/issues/me`. Authorized staff update status/assignment via `PATCH /maintenance/issues/{issueId}`.

## 11. Admin: Manage Rooms, Staff, Pricing & Reports
- Rooms: `POST /admin/rooms`, `PATCH /admin/rooms/{roomId}`, `DELETE /admin/rooms/{roomId}` (deactivation/soft delete recommended).
- Staff: `GET /admin/staff`, `POST /admin/staff`, `PATCH /admin/staff/{staffId}`.
- Policies: `GET/POST /admin/policies`, `PATCH /admin/policies/{policyId}`.
- Service requests: `GET /admin/service-requests`; authorized staff updates status/assignment with `PATCH /service-requests/{requestId}`.
- Pricing: `PATCH /admin/room-types/{roomTypeId}/price`.
- Reports: `GET /admin/reports?from=...&to=...&reportType=...`.
- Admin dashboard tables/statistics consume the admin room, booking, staff, service-request and report endpoints.
- Every Admin management route requires Admin authorization; staff dashboards only return assigned operational work.
