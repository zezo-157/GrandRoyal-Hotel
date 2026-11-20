# حزمة تسليم الـBackend — Grand Royal Hotel

**هذه الوثيقة هي نقطة الاتفاق بين Angular Frontend ومطور Node.js Backend.** المسارات أدناه عقد REST مقترح ومحدد للتنفيذ، وليست ادعاءً بأن خادمًا أو قاعدة بيانات موجودان بالفعل.

## 1) مصدر المتطلبات

تمت مطابقة العقد مع المستندات المسلّمة للمشروع:
- `HOTEL MANAGEMENT SYSTEM — ERD`
- `HOTEL MANAGEMENT SYSTEM — UML CLASS DIAGRAM (ERD field names preserved + data types added)`
- `Hotel Management System | UML Sequence Diagrams` (11 سيناريو)

## 2) التقنية والاتصال

- Frontend: Angular 20 Standalone + TypeScript 5.9 + RxJS.
- Backend المقترح: Node.js REST API.
- Base URL المحلي الحالي: `http://localhost:3000/api` في `src/environments/environment.ts`.
- صيغة JSON: camelCase. أسماء أعمدة قاعدة البيانات تظل كما في ERD (snake_case).
- المعرفات `int` حسب UML، وتُرسل كـ JSON number. `bookingReference` قيمة عرض مشتقة من `bookingId` وليست عمودًا إضافيًا في ERD.
- التواريخ: `YYYY-MM-DD`، والتوقيت: ISO-8601 UTC.
- المبالغ: JSON number وتمثل Decimal؛ على الخادم استخدام Decimal/NUMERIC وليس floating-point للحسابات المالية.
- كل الردود الناجحة مغلفة في `{ "data": ... }`، والأخطاء في `{ "statusCode", "code", "message", "details?" }`.
- توثيق OpenAPI: `openapi.yaml`.

## 3) خريطة الـEndpoints المقترحة

| المجال | المسارات |
|---|---|
| Auth | `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout` |
| Rooms | `GET /rooms`, `GET /room-types`, `GET /rooms/availability`, `GET /nationalities` |
| Booking | `POST /bookings`, `GET /bookings/me`, `GET /bookings/{id}`, `GET /bookings/by-reference/{reference}`, `PATCH /bookings/{id}`, `GET /bookings/{id}/cancellation-quote`, `POST /bookings/{id}/cancel` |
| Discount | `POST /discounts/validate` |
| Payments & Refunds | `POST /payments`, `POST /payments/{id}/verify`, `GET /refunds/{id}` |
| Policies & Guest requests | `GET /policies`, `POST /service-requests` (bookingReference), `GET /service-requests/me`, `PATCH /service-requests/{id}`, `GET /admin/service-requests`, `POST /feedback` (bookingReference), `POST /chatbot/messages` |
| Reception | `POST /reception/bookings/{id}/check-in`, `GET /reception/bookings/{id}/checkout-preview`, `POST /reception/bookings/{id}/check-out`, `GET /invoices/by-booking/{bookingId}` |
| Housekeeping & Maintenance | `GET /housekeeping/tasks/me`, `POST /housekeeping/tasks`, `POST /housekeeping/tasks/{id}/complete`, `POST /maintenance/issues`, `GET /admin/maintenance/issues`, `PATCH /maintenance/issues/{id}` |
| Admin | `POST/PATCH/DELETE /admin/rooms`, `GET/POST/PATCH /admin/staff`, `GET/POST/PATCH /admin/policies`, `PATCH /admin/room-types/{id}/price`, `GET /admin/reports` |

تفاصيل الـschemas والـrequest/response في `openapi.yaml`، والـAngular typed client في `src/app/core/services/hotel-api.service.ts`. خطوات السيناريوهات الـ11 موجودة في `sequence-workflow-mapping.md`، وملف PostgreSQL starter schema في `database-schema.postgresql.sql`.

## 4) قواعد العمل التي لا يجوز كسرها

### Booking & availability
1. availability endpoint هو المصدر الوحيد للحقيقة؛ لا يعتمد الخادم على توفر الغرفة الظاهر سابقًا في الواجهة.
2. أعد فحص التوفر داخل عملية إنشاء الحجز نفسها (transaction/locking مناسب) لتجنب double booking.
3. إنشاء الحجز يبدأ بحالة `Pending`.
4. لا يصبح `Confirmed` إلا بعد تأكيد نجاح الدفع من مزود الدفع/التحقق server-to-server.
5. `price_at_booking` يحفظ السعر وقت الحجز، ولا يتغير تلقائيًا عند تعديل سعر نوع الغرفة لاحقًا.
6. لا تقبل `roomId` إذا كانت الغرفة غير متاحة أو سعتها أقل من `guestsCount` أو حالتها Maintenance/Occupied.

### Modify booking
- افحص التوفر للتواريخ/الغرفة الجديدة وأعد حساب السعر.
- عند عدم التوفر، ارفض التعديل واترك الحجز الأصلي دون أي تغيير.
- إذا نتج مبلغ إضافي، يلزم دفعه قبل تثبيت التعديل. لا تُلغِ أو تستبدل الحجز الأصلي قبل نجاح العملية.

### Cancellation & refund
- احسب رسوم الإلغاء والمبلغ المتوقع إرجاعه من `HOTEL_POLICY` وسياسة الفندق.
- الإلغاء لا يعني اكتمال رد المال. أنشئ Refund فقط إذا كان مستحقًا، وسجل حالته منفصلة عن حالة الحجز.
- لا تُرجع `Succeeded` إلا بعد تأكيد مزود الدفع. استخدم webhook موثّقًا للتحقق من حالة الدفع/الاسترداد.

### History & authorization
- `GET /bookings/me` يستخرج guestId من جلسة المستخدم، ولا يقبل guestId من العميل.
- تحديث ServiceRequest مسموح للأدوار المخولة فقط، ويجب التحقق من صلاحية تعيين assignedStaffId.
- تحقق من ملكية الحجز في كل تفاصيل/تعديل/إلغاء/feedback/service request. عند استقبال `bookingReference` في feedback أو service request، حوّله إلى `bookingId` داخل الخادم بعد التحقق من الملكية. لا تعتمد على إخفاء الأزرار في الواجهة.

### Reception
- check-in يتطلب حجزًا صالحًا وبيانات تحقق هوية؛ عند فشل التحقق لا تغير حالة الحجز.
- checkout preview يعرض الرسوم قبل التأكيد.
- عند تأكيد checkout: أنشئ Invoice واحدة فقط لكل Booking (ERD: `booking_id` UNIQUE)، احسب subtotal/tax/total وفق سياسة الفندق، ثم حدّث الحالة إلى CheckedOut داخل transaction.

### Housekeeping & maintenance
- لا تجعل الغرفة Available بمجرد وضع مهمة التنظيف Completed؛ يلزم `inspectionPassed=true` إذا كان الفحص مطلوبًا.
- عند تسجيل Maintenance Issue على غرفة، غيّر حالة الغرفة إلى Maintenance في نفس العملية.
- تحديث حالة البلاغ يجب أن يحتفظ بسجل التغييرات والموظف المسؤول، ولا يعيد الغرفة إلى Available إلا بعد إغلاق البلاغ والتحقق من جاهزيتها.
- assigned_staff_id اختياري ويمكن تعيينه لاحقًا.

### Security
- `password_hash` لا يظهر أبدًا في أي response ولا في Frontend model.
- استخدم password hashing قويًا، JWT/refresh rotation أو session آمنة، RBAC للأدوار Guest/Receptionist/Housekeeping/Admin.
- لا تستقبل بيانات البطاقة الخام في Angular API. استخدم hosted checkout/tokenization من مزود الدفع.
- تحقق من كل المدخلات، rate limit على auth، audit logs للعمليات الحساسة، وCORS مقيد على origins الفعلية.

## 5) حالات/Enums مقترحة

الـERD/Class Diagram يسمي حقول status لكنه لا يحدد جميع قيم enums؛ لذلك القيم التالية **اقتراح تنفيذي** يجب اعتمادها مع الفريق قبل تثبيتها في قاعدة البيانات:

- BookingStatus: `Pending | Confirmed | CheckedIn | CheckedOut | Cancelled`
- RoomStatus: `Available | Reserved | Occupied | Cleaning | Maintenance`
- PaymentStatus: `Pending | Authorized | Paid | Failed | Refunded | PartiallyRefunded`
- RefundStatus: `Pending | Processing | Succeeded | Failed`
- TaskStatus: `Pending | InProgress | Completed`
- IssueStatus: `Open | Assigned | InProgress | Resolved | Closed`
- RequestStatus: `Pending | Assigned | InProgress | Completed | Cancelled`

## 6) ERD mapping (أسماء الكيانات كما في المستند)

| ERD Entity | JSON resource | ملاحظات |
|---|---|---|
| HOTEL_POLICY | policies | سياسة نشطة/غير نشطة |
| ROOM_TYPE | roomTypes | capacity, basePrice |
| ROOM | rooms | roomTypeId FK، roomNumber unique |
| STAFF | staff | role, employmentStatus |
| CLEANING_TASK | cleaningTasks | staffId, roomId, scheduledAt, completedAt |
| MAINTENANCE_ISSUE | maintenanceIssues | reportedByStaffId، priority، status |
| GUEST | guests / auth user | password_hash خادمي فقط |
| NATIONALITY | nationalities | countryName |
| BOOKING | bookings | guestId, roomId, optional discountId |
| DISCOUNT | discounts | code unique، validity dates |
| PAYMENT | payments | bookingId، gatewayReference |
| REFUND | refunds | paymentId |
| INVOICE | invoices | bookingId unique |
| FEEDBACK | feedback | guestId, bookingId |
| SERVICE_REQUEST | serviceRequests | assignedStaffId nullable |
| CHATBOT_CONVERSATION | chatbot/conversations | guestId nullable |
| CHATBOT_MESSAGE | chatbot/messages | conversationId FK |

## 7) Acceptance checklist لمطور الـBackend

- [ ] جميع المسارات موثقة في OpenAPI وتُرجع envelope موحدًا.
- [ ] Authentication + RBAC + ownership checks تعمل server-side.
- [ ] Availability + booking creation atomicان ويمنعان الحجز المزدوج.
- [ ] Payment callback/webhook موثق ومتحقق من التوقيع؛ لا تثق في redirect من المتصفح وحده.
- [ ] Modify booking failure leaves original booking unchanged.
- [ ] Cancellation quote/refund follows active HOTEL_POLICY and keeps refund status independent.
- [ ] Invoice unique per booking and totals computed server-side.
- [ ] Check-in identity verification required before status update.
- [ ] Room returns Available only after cleaning and required inspection.
- [ ] Maintenance issue changes room status to Maintenance.
- [ ] Admin endpoints enforce Admin role.
- [ ] Integration tests cover all 11 Sequence Diagram workflows.

## 8) حدود النسخة الحالية

هذه حزمة تسليم عقد وتكامل للـBackend، وليست Backend implementation. لا توجد قاعدة بيانات أو خدمة Node.js ضمن هذا المشروع. صفحات الواجهة الحالية ما زال بعضها يستخدم سلوك prototype محليًا عبر `PageBase` و`BookingDemoStore`؛ وجود `HotelApiService` يعني أن عميل API typed جاهز، لكنه لا يعني أن كل شاشة تم توصيلها به بالفعل. بعد تسليم هذا العقد، على مطور الـBackend تنفيذ المسارات ثم يتم توصيل كل صفحة واختبارها end-to-end.

## 9) تشغيل الواجهة

من مجلد `GrandRoyal-Angular`:

```bash
npm install
npm start
```

الواجهة تستخدم `http://localhost:3000/api` افتراضيًا. غيّر `src/environments/environment.ts` إذا كان عنوان الخادم مختلفًا. شغّل `npm run build` قبل التسليم/النشر.


### Additional payment behavior
`PATCH /bookings/{bookingId}` returns `ModifyBookingResult`. When `paymentRequired` is true, the API must include `paymentCheckoutUrl` (or another explicitly agreed payment continuation) and must not finalize changed dates/pricing until payment succeeds. For booking creation, return `paymentRequired`, and do not ask the frontend to create a second payment session if a payment/session is already included in the response.


### مصادقة وتجديد الجلسة
الواجهة تحتفظ بـAccess Token قصير العمر في الذاكرة فقط. يجب أن يضع Backend Refresh Token دوّارًا في Cookie بخصائص `Secure; HttpOnly`، وألا يعيده في JSON أو يخزنه المتصفح في localStorage. يجب تفعيل CORS credentials للمصدر المحدد فقط، وتنفيذ تدوير الـCookie في `/auth/refresh` وإبطالها ومسحها في `/auth/logout`.

### Currency and payment response fields
The ERD stores monetary values as amounts without an explicit currency column. The API may return an optional ISO 4217 `currency` code with room types, bookings, payments, and invoices so the frontend can display amounts without assuming USD. If a booking creation response says `paymentRequired: true`, return a usable `paymentCheckoutUrl` whenever a payment session already exists; otherwise the frontend will create one through `POST /payments`. Do not return an existing pending payment without a way to continue checkout.

### Booking ownership and payment return URL
For `POST /bookings`, derive `guestId` from the authenticated access token; never trust a guest identifier supplied by the browser. Validate dates, room inventory, room capacity, guest details, discount, and quoted price on the server. For hosted payment, the frontend sends a return URL containing `bookingReference`; the payment service must append/return the created `paymentId` as a query parameter (or provide an equivalent signed result reference) so the frontend can call `POST /payments/{paymentId}/verify` after redirect. Payment success must be confirmed by a signed provider webhook/server-side verification, not by a client-side success query alone.

### Operational security
Enforce object ownership on guest booking/service-request/feedback/invoice reads and writes. Enforce staff assignment before staff update an assigned service request or maintenance issue. Validate room status transitions, inspection completion, check-in identity verification, check-out financial settlement, refund eligibility, and refund status on the server. Apply rate limits and non-enumerating responses to password reset/contact endpoints, and use Origin/CSRF protections for cookie-authenticated refresh/logout operations.
