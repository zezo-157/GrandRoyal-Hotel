# صفحات المشروع

- `/` — Home
- `/about` — About
- `/admin-dashboard` — Admin Dashboard
- `/booking-details` — Booking Details
- `/booking-history` — Booking History
- `/booking-management` — Booking Management
- `/booking` — Booking
- `/cancel-booking` — Cancel Booking
- `/contact` — Contact
- `/executive-details` — Executive Details
- `/feedback` — Feedback
- `/forgot-password` — Forgot Password
- `/guest-dashboard` — Guest Dashboard
- `/hotel-services` — Hotel Services
- `/invoice-management` — Invoice Management
- `/login` — Login
- `/modify-booking` — Modify Booking
- `/my-service-requests` — My Service Requests
- `/policy-management` — Policy Management
- `/presidential-details` — Presidential Details
- `/receptionist-dashboard` — Receptionist Dashboard
- `/register` — Register
- `/room-details` — Room Details
- `/room-management` — Room Management
- `/rooms` — Rooms
- `/service-requests-management` — Service Requests Management
- `/staff-dashboard` — Staff Dashboard
- `/staff-management` — Staff Management


## مكوّن عام

- `ChatbotWidgetComponent` — مساعد محادثة يظهر في جميع الصفحات، وليس Route مستقلًا. يتصل بمسار `POST /chatbot/messages` عند تشغيل الـBackend.

## صلاحيات المسارات

- عامة: `/`, `/about`, `/contact`, `/rooms`, `/room-details`, `/executive-details`, `/presidential-details`, `/login`, `/register`, `/forgot-password`.
- Guest: `/booking`, `/guest-dashboard`, `/booking-history`, `/booking-details`, `/modify-booking`, `/cancel-booking`, `/hotel-services`, `/my-service-requests`, `/feedback`.
- Admin: `/admin-dashboard`, `/booking-management`, `/room-management`, `/staff-management`, `/policy-management`, `/service-requests-management`.
- Admin أو Receptionist: `/receptionist-dashboard`, `/invoice-management`.
- Admin أو Staff أو Housekeeping أو Maintenance: `/staff-dashboard`.

هذه Guards على الواجهة لتحسين تجربة المستخدم فقط؛ يجب أن يفرض Backend الصلاحيات وملكية السجلات على كل endpoint.
