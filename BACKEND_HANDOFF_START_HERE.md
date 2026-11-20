# Backend Handoff — Read This First

مطور الـBackend يبدأ من هنا ثم يقرأ بالترتيب:

1. `REQUIREMENTS_TRACEABILITY_AR.md` — ربط السيناريوهات بالصفحات والخدمات وحالة التنفيذ الحالية.
2. `docs/backend-handoff/README_AR.md` — قواعد العمل، ERD mapping، جميع مجموعات الـAPI، وقائمة التسليم.
3. `docs/backend-handoff/sequence-workflow-mapping.md` — ربط السيناريوهات الـ11 بالـAPI خطوة بخطوة.
4. `docs/backend-handoff/openapi.yaml` — العقد التفصيلي بصيغة OpenAPI 3.0.3 (49 route).
5. `docs/backend-handoff/database-schema.postgresql.sql` — PostgreSQL starter schema مستخلص من ERD.
6. `src/app/core/models/hotel.models.ts` و`src/app/core/models/hotel-api.contract.ts` — نماذج البيانات وDTOs في Angular.
7. `src/app/core/services/hotel-api.service.ts` — typed Angular API client والمسارات التي يستدعيها.

## الاتفاق الأساسي

- API root: `http://localhost:3000/api` (قابل للتغيير في `src/environments/environment.ts`).
- JSON camelCase، وIDs أرقام int، والتاريخ `YYYY-MM-DD`، والتوقيت ISO-8601.
- Success envelope: `{ "data": ... }`.
- Error body: `{ "statusCode": 400, "code": "VALIDATION_ERROR", "message": "...", "details": ... }`.
- جميع المسارات المحمية تستخدم `Authorization: Bearer <accessToken>`.
- لا تُرسل `password_hash` للمتصفح، ولا تستقبل بيانات البطاقة الخام.

## ملاحظة مهمة

الـOpenAPI يحدد عقد التنفيذ المقترح المستخلص من مستندات التصميم (49 مسارًا و71 Schema). لا يوجد Backend ضمن هذا الـZIP، لذلك لم يتم اختبار أي استجابة خادمية فعلية. الشاشات التشغيلية الأساسية تستدعي المسارات الموثقة، لكن اعتمادها النهائي يتطلب تنفيذ Node.js واختبار قواعد العمل والصلاحيات وتدفقات الدفع والفواتير والهوية. بعض التفاعلات ما زالت تستخدم DOM APIs في PageBase، والسجلات التجريبية القديمة فقط تحتفظ بـfallback محلي.


## Additional public forms
The frontend also calls `POST /auth/forgot-password` and `POST /contact/messages`. The password-reset response must not disclose whether an email address belongs to an account; apply rate limiting and deliver reset links out of band. Contact messages should be validated, rate-limited, and delivered or persisted by the backend.


## Authentication cookie and CORS requirements
The frontend keeps only the short-lived access token in memory. The Node.js API must set a rotating refresh token as a `Secure; HttpOnly` cookie (for local development, configure an appropriate non-production cookie policy), accept credentialed requests on `/auth/refresh` and `/auth/logout`, and allow credentials only for the exact frontend origin. Do not return refresh tokens in JSON or store them in browser storage. Login/register should set the cookie; refresh should rotate it; logout should revoke and clear it.

## Currency and payment continuation
The ERD stores monetary amounts without a currency column. The API may return an optional ISO 4217 `currency` code with room types, bookings, payments, and invoices. When `paymentRequired` is true and a payment session already exists, include a usable `paymentCheckoutUrl`; otherwise the frontend requests a new payment session through `POST /payments`. Never confirm a booking or booking modification until the payment provider/webhook verifies success.

## Booking ownership and payment return
For `POST /bookings`, derive `guestId` from the authenticated access token and do not trust a browser-supplied guest identifier. The frontend sends a return URL containing `bookingReference`; the payment provider/backend should append or otherwise return `paymentId` so the frontend can call `POST /payments/{paymentId}/verify` after redirect. Only server-side verification/webhook can confirm payment.
