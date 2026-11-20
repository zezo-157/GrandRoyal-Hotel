# مصفوفة تتبّع المتطلبات — Grand Royal Hotel

هذه المصفوفة تربط المستندات التحليلية بصفحات Angular وعقود الـAPI المقترحة. وجود الصفحة أو الدالة في العقد لا يعني أن العملية أصبحت متصلة بخادم فعلي.

| # | السيناريو في Sequence Diagrams | صفحات الواجهة | خدمات/مسارات API المقترحة | وضع Frontend الحالي |
|---:|---|---|---|---|
| 1 | Register & Login | `/register`, `/login`, `/forgot-password` | `getNationalities`, `register`, `login`, `refresh`, `logout`, `requestPasswordReset` — `/nationalities`, `/auth/*` | تسجيل الدخول والتسجيل وطلب إعادة تعيين كلمة المرور تستدعي `HotelApiService`، ويتم جلب الجنسيات من API؛ Access Token في الذاكرة وRefresh Cookie HttpOnly لاستعادة الجلسة؛ يجب على Backend تدوير وإبطال الـCookie وتطبيق CORS/RBAC |
| 2 | Search Room & Book | `/`, `/rooms`, `/room-details`, `/booking` | `searchAvailability`, `createBooking`, `validateDiscount`, `createPayment`, `verifyPayment` | صفحة الغرف والتفاصيل تحمل أسعار أنواع الغرف والسعة من API؛ نموذج الصفحة الرئيسية يمرر تواريخ البحث وعدد الضيوف لنموذج الحجز؛ نموذجا العميل والإدارة يستعلمان عن التوفر وينشئان الحجز وجلسة الدفع عبر API؛ نموذج العميل يدعم التحقق الاختياري من الخصم ويحترم `paymentRequired` ولا ينشئ جلسة دفع مكررة؛ بعد رجوع بوابة الدفع تُستدعى `verifyPayment`، لكن تأكيد الدفع النهائي يظل مسؤولية Webhook/Backend |
| 3 | Modify Booking | `/booking-history`, `/booking-details`, `/modify-booking` | `getBooking`, `getBookingByReference`, `modifyBooking`, `searchAvailability`, payment endpoints | الحجوزات الخادمية تستدعي `getBookingByReference` و`modifyBooking`؛ إذا تطلب التعديل دفعًا إضافيًا يتعامل Frontend مع `paymentCheckoutUrl`، والـfallback المحلي محدود ببيانات Demo القديمة؛ يلزم اختبار تسعير Backend |
| 4 | Cancel Booking & Refund | `/booking-history`, `/booking-details`, `/cancel-booking` | `getBookingByReference`, `getCancellationQuote`, `cancelBooking`, `getRefund` | الحجوزات الخادمية تستدعي Cancellation Quote ثم cancelBooking وتعرض حالة Refund منفصلة؛ بيانات Demo القديمة لها fallback محلي فقط |
| 5 | View Booking History | `/guest-dashboard`, `/booking-history`, `/booking-details` | `getMyBookings`, `getBookingByReference` | سجل الحجوزات يجلب `getMyBookings` من API، وتفاصيل الحجز تُحمّل حسب المرجع؛ يلزم اختبار ملكية الحجز من Backend |
| 6 | Chatbot FAQs, Recommendations & Policies | `ChatbotWidgetComponent` العام | `sendChatMessage`, `getPolicies`, `getRooms`, `searchAvailability` | Widget يرسل الرسائل إلى `sendChatMessage` ويحافظ على conversationId؛ Backend مسؤول عن استرجاع السياسات والغرف والتوفر والإجابة الفعلية |
| 7 | Receptionist Check-in | `/receptionist-dashboard`, `/booking-management` | `getAdminBookings`, `getBookingByReference`, `receptionistCheckIn` | واجهة الاستقبال تستدعي جلب الحجز ثم `receptionistCheckIn` بعد إدخال مرجع الوثيقة وتأكيد الموظف للفحص؛ تحقق الخادم يظل إلزاميًا |
| 8 | Receptionist Check-out & Invoice | `/receptionist-dashboard`, `/invoice-management` | `previewCheckOut`, `confirmCheckOut`, `getInvoice`, `getAdminInvoices` | واجهة الاستقبال تستدعي `previewCheckOut` ثم `confirmCheckOut`، وصفحة الفواتير تجلب القائمة والإحصائيات من API وتبحث عن فاتورة حسب مرجع الحجز؛ الحساب النهائي من Backend |
| 9 | Housekeeping | `/staff-dashboard`, `/service-requests-management` | `getAssignedCleaningTasks`, `createCleaningTask`, `completeCleaningTask`, `getMyAssignedServiceRequests`, `getMyMaintenanceIssues` | لوحة الموظف تجلب مهام النظافة وطلبات الخدمة المسندة والبلاغات المرتبطة بحسابه؛ يستطيع تحديث حالة طلبه المسند، ويستدعي completeCleaningTask بعد تأكيد نجاح التنظيف والفحص؛ يجب أن يفرض Backend شرط inspectionPassed قبل إتاحة الغرفة |
| 10 | Maintenance Issue | `/hotel-services`, `/staff-dashboard`, `/service-requests-management`, `/room-management`, `/contact` | `reportMaintenanceIssue`, `getMaintenanceIssues`, `getMyMaintenanceIssues`, `updateMaintenanceIssue` | الموظف يستطيع إرسال بلاغ عبر API، ولوحة الإدارة تجلب البلاغات وتحدّث الحالة والأولوية والتعيين؛ لوحة الموظف تعرض البلاغات المسندة/المبلّغ عنها؛ Backend مسؤول عن تحويل الغرفة إلى Maintenance |
| 11 | Admin Manage Rooms, Staff, Pricing & Reports | `/admin-dashboard`, `/room-management`, `/staff-management`, `/policy-management`, `/booking-management`, `/invoice-management` | `createRoom`, `updateRoom`, `deactivateRoom`, `getStaff`, `createStaff`, `updateStaff`, `updateRoomTypePrice`, `getAdminReport`, policy endpoints | إسناد مهام النظافة من لوحة الإدارة، وجداول لوحة الإدارة وبيانات الإحصائيات وقائمة حجوزات الإدارة/الاستقبال والسياسات وطلبات الخدمة والصيانة وإدارة الغرف/الموظفين متصلة بواجهات API؛ تحديث أسعار أنواع الغرف والتقارير تستدعي API؛ يلزم اختبار دقة البيانات والصلاحيات مع Backend |

## تغطية ERD

توجد نماذج TypeScript للكيانات الـ17: `HOTEL_POLICY`, `ROOM`, `ROOM_TYPE`, `STAFF`, `CLEANING_TASK`, `MAINTENANCE_ISSUE`, `INVOICE`, `DISCOUNT`, `BOOKING`, `PAYMENT`, `REFUND`, `FEEDBACK`, `SERVICE_REQUEST`, `GUEST`, `NATIONALITY`, `CHATBOT_CONVERSATION`, `CHATBOT_MESSAGE`.

## تغطية UML Class Diagram

عقود `HotelApiService` و`hotel-api.contract.ts` تغطي عمليات الحجز والتعديل والإلغاء والدفع والتحقق، إدارة الغرف والأسعار، مهام التنظيف، بلاغات الصيانة وتحديثها، طلبات الخدمة وتحديثها، الفواتير، وعمليات الإدارة. تظل قواعد العمل النهائية ومسؤوليات الأمان على Backend.

## شروط القبول قبل Production

- [ ] كل شاشة تشغيلية تستدعي API الحقيقي وتعرض Loading / Empty / Error / Success states.
- [ ] جميع النماذج تستخدم Angular Reactive Forms أو آلية Angular typed مناسبة، مع Validators.
- [ ] إزالة Demo localStorage من المسارات الإنتاجية.
- [ ] تطبيق Auth/RBAC/ownership checks من الخادم وحماية المسارات في Angular كطبقة UX إضافية.
- [ ] اختبار جميع السيناريوهات الـ11 مع Backend حقيقي.
- [ ] `npm ci`, `npm run check:static`, `npm run build` ناجحة في GitHub Actions وعلى جهاز التطوير.
