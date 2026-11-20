# Grand Royal Hotel — Angular Frontend

واجهة Grand Royal Hotel مبنية باستخدام Angular 20 وTypeScript. المستودع يحتوي على الواجهة الأمامية فقط، بالإضافة إلى عقود API ووثائق تسليم تساعد مطور Node.js على تنفيذ الـBackend وربطه.

> **مهم:** وجود صفحات أو API client لا يعني أن الخادم موجود أو أن العمليات الحقيقية تعمل. إنشاء الحجز للعميل والإدارة يستدعي API، لكن لا توجد داخل هذا المستودع قاعدة بيانات أو Backend أو مزود مصادقة أو بوابة دفع فعلية؛ السجلات التجريبية القديمة فقط قد تستخدم fallback محليًا.

## المتطلبات

- Node.js: إصدار 20.19+ أو 22.12+.
- npm: الإصدار المرفق مع Node.js.

## تشغيل المشروع محليًا

من داخل مجلد `GrandRoyal-Angular`:

```bash
npm ci
npm start
```

افتح `http://localhost:4200` بعد ظهور رسالة نجاح Angular CLI.

## الفحوصات والبناء

فحص الملفات والمسارات الأساسية دون الحاجة إلى تشغيل Angular:

```bash
npm run check:static
```

بناء نسخة الإنتاج:

```bash
npm run build
```

ملفات الإنتاج تُنشأ في `dist/`. لا ترفع `node_modules/` أو `dist/` أو `.angular/` إلى GitHub؛ هذه المسارات مستثناة في `.gitignore`.

## بنية المشروع

- `src/app/pages/`: 28 صفحة Angular Standalone.
- `src/app/shared/chatbot-widget/`: مساعد محادثة عام ظاهر على صفحات الموقع، يستدعي `HotelApiService` ويعرض رسالة واضحة عند عدم اتصال الخادم.
- `src/app/app.routes.ts`: مسارات Angular Router.
- `src/app/shared/page-base.ts`: سلوك مشترك موروث حاليًا بين الصفحات؛ بعضه ما زال يستخدم DOM APIs، ويحتاج إعادة تنظيم تدريجية إلى Angular state وbindings.
- `src/app/core/models/hotel.models.ts`: نماذج TypeScript لكيانات الفندق.
- `src/app/core/models/hotel-api.contract.ts`: DTOs وعقود الطلبات والاستجابات والـenums المقترحة.
- `src/app/core/services/hotel-api.service.ts`: Typed HTTP client لمسارات الـAPI المقترحة.
- `src/app/core/services/auth-session.service.ts` و`auth.interceptor.ts`: الاحتفاظ بـAccess Token في الذاكرة وإرفاقه بطلبات API؛ استعادة الجلسة تعتمد على Refresh Cookie من نوع HttpOnly يضبطها Backend.
- `src/app/core/services/auth.guard.ts`: حماية أولية لمسارات الضيف والموظفين والأدوار الإدارية؛ الخادم يظل مسؤولًا عن authorization الحقيقي.
- `src/app/core/services/booking-demo.store.ts`: تخزين متصفح قديم لبيانات Demo فقط؛ الحجوزات الجديدة والعمليات الإدارية تستخدم `HotelApiService`، مع fallback محدود للسجلات التجريبية القديمة.
- `src/environments/environment.ts`: عنوان API المحلي `http://localhost:3000/api`.
- `src/environments/environment.prod.ts`: يستخدم `/api` في Production؛ يجب إعداد Reverse Proxy في الاستضافة لتمرير `/api` إلى خادم Node.js.
- `src/styles.css`: الهوية البصرية والأنماط العامة، مع أساس لحالات keyboard focus وdisabled وreduced motion.

## تتبّع المتطلبات

راجع `REQUIREMENTS_TRACEABILITY_AR.md` لمعرفة ربط كل سيناريو من الـ11 بالصفحات وعقود API وحالة التنفيذ الحالية.

## تسليم الـBackend

ابدأ بقراءة `BACKEND_HANDOFF_START_HERE.md`، ثم راجع بالترتيب:

1. `docs/backend-handoff/README_AR.md`
2. `docs/backend-handoff/sequence-workflow-mapping.md`
3. `docs/backend-handoff/openapi.yaml`
4. `docs/backend-handoff/database-schema.postgresql.sql`
5. نماذج TypeScript وخدمة `HotelApiService` داخل `src/app/core/`.

العقد الحالي اقتراح تقني مستخلص من ERD وUML وSequence Diagrams؛ يجب الاتفاق على أسماء المسارات والـenums النهائية بين مطورَي Frontend وBackend قبل التنفيذ.

## الحالة الوظيفية والحدود الحالية

- صفحات الواجهة الـ28 ومساراتها موجودة.
- نموذج حجز العميل يستدعي API للتحقق من التوفر وإنشاء الحجز والتحقق الاختياري من الخصم وبدء الدفع؛ لا يعتبر الحجز مؤكدًا إلا بعد تأكيد الخادم. التعديل والإلغاء يستدعيان API للحجوزات الخادمية ويعرض الإلغاء عرض الاسترداد قبل التأكيد؛ السجلات التجريبية القديمة فقط لها fallback محلي.
- إنشاء الحجز من لوحة الإدارة والعميل يستدعي API. إدارة الغرف والموظفين وطلبات الخدمات والتقييمات والتقارير والفواتير والنظافة والصيانة والاستقبال ولوحات العميل والموظف والإدارة تستدعي API وتتطلب تشغيل Backend.
- تسجيل الدخول والتسجيل وطلب إعادة تعيين كلمة المرور تستدعي API، مع تحميل الجنسيات من الخادم. Access Token محفوظ في الذاكرة فقط، والـRoute Guards تحاول استعادة الجلسة عبر Refresh Cookie HttpOnly؛ يجب على Backend إصدار الـCookie وتدويرها وإبطالها، وتطبيق CORS credentials وأسماء الأدوار والصلاحيات.
- الواجهة تستدعي مسارات الدفع والفواتير والاسترداد والتوفر وCheck-in/Check-out والمهام والصيانة والإدارة؛ لا تعمل فعليًا إلا عند تنفيذ Backend وقواعد العمل ومزود الدفع والتحقق من الهوية.
- الشاشات التشغيلية الأساسية تستدعي `HotelApiService` والعقد المقترح؛ يلزم اختبارها مع Node.js فعلي واعتماد تفاصيل الاستجابات والصلاحيات قبل الإنتاج.
- بعض التفاعلات العامة في `PageBase` تعتمد على DOM manipulation؛ راجع `FRONTEND_AUDIT_AR.md` قبل اعتبار الواجهة مكتملة إنتاجيًا.

## الفحوصات المسجلة

- تم إصلاح Doctype في `src/index.html` بعد اكتشاف انقسامه إلى سطرين.
- فحص HTML parsing لقوالب الصفحات الـ28: ناجح.
- فحص المعرّفات المكررة داخل القوالب: لم تُكتشف معرّفات مكررة.
- فحص روابط Angular الداخلية مقابل المسارات: الروابط الجذرية `/` وباقي المسارات معرفة في Router.
- فحص ملف OpenAPI: YAML صالح، OpenAPI 3.0.3، ويحتوي 49 مسارًا و71 Schema.
- **لم يكتمل Angular production build في بيئة التجهيز**؛ محاولة تثبيت الاعتماديات من npm انتهت بمهلة اتصال، ولذلك لا ندّعي نجاح `npm run build` هنا. يجب تنفيذ `npm ci` ثم `npm run build` على جهاز التطوير قبل النشر.

## رفع المشروع على GitHub

ارفع محتويات هذا المجلد `GrandRoyal-Angular` إلى مستودع GitHub. يوجد Workflow في `.github/workflows/angular-build.yml` لتشغيل `npm ci` و`npm run build` تلقائيًا عند Push أو Pull Request على `main` أو `master`. لا ترفع `node_modules` أو `dist` أو ملفات البيئة السرية. يمكن ضبط عنوان API في `src/environments/environment.ts`، ولا تضع مفاتيح سرية أو بيانات دفع في كود المتصفح.
