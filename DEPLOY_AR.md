# رفع Grand Royal على الإنترنت (مجاني بالكامل)

الفكرة: ٣ خدمات مجانية بدون كارت بنكي، وكل واحدة بتعمل حاجة:

| الخدمة | بتعمل إيه | الرابط |
|---|---|---|
| **Neon** | قاعدة البيانات (Postgres) | neon.com |
| **Render** | الـ API (الباك إند) | render.com |
| **Netlify** | الواجهة (الأنجولار) وبتحوّل `/api` للـ API | netlify.com |

الدفع في النسخة دي **تجريبي** (صفحة فيها زرار Pay (test) ومفيش فلوس بتتحرك)، والـ API بيشتغل بوضع `DEMO_MODE=true` عشان كده. ده مناسب لمشروع جامعي، وما يتستخدمش لفندق حقيقي.

> الخطط المجانية بتتغيّر. الأرقام هنا متراجعة في نوفمبر 2026. لو أي موقع طلب كارت، وقّف وقولّي.

## ملاحظات لازم تعرفها قبل ما تبدأ

- **Render المجاني بينام بعد ١٥ دقيقة بدون زيارات.** أول طلب بعدها بياخد حوالي دقيقة. الواجهة بتصحّي الـ API أول ما الصفحة تفتح، فافتح الموقع **قبل العرض بدقيقتين**.
- **ما تعملش "pinger" يفضل يصحّي الـ API طول اليوم.** فيه job بتشتغل كل دقيقة على القاعدة، فكده Neon مش هيرتاح وهتخلّص ساعاته المجانية في نص الشهر.
- أي باسورد أو مفتاح (Neon, Groq, JWT) **بيتكتب في إعدادات الخدمة بس**، مش في الكود ولا في الشات.

## الخطوة ١: ارفع الكود على GitHub

الفولدر عندك مفيهوش remote. اعمل repo فاضي على GitHub (اسمه مثلًا `grandroyal-hotel`، مش Public لو مش عايز)، وبعدها من جذر المشروع:

```powershell
git remote add origin https://github.com/<اسمك>/grandroyal-hotel.git
git push -u origin feature/backend
```

(لو الريبو بتاع زميلك الأصلي على GitHub، اعمل Fork وارفع على الـ Fork بتاعك.)

## الخطوة ٢: قاعدة البيانات (Neon)

1. سجّل في neon.com واعمل Project (أي اسم، وأقرب Region).
2. من لوحة Neon خد الـ **connection string**. شكلها `postgresql://...neon.tech/neondb?sslmode=require`. احتفظ بيها لنفسك.

## الخطوة ٣: الـ API (Render)

1. سجّل في render.com بحساب GitHub.
2. **New → Web Service** وربطه بالريبو، وخلّي الـ Branch `feature/backend`.
3. الإعدادات:
   - **Name:** `grandroyal-api` (لو الاسم مأخوذ اختار غيره، وافتكر الرابط النهائي)
   - **Root Directory:** `backend`
   - **Runtime:** Node
   - **Build Command:** `npm ci --include=dev && npm run build`
   - **Start Command:** `node dist/main.js`
   - **Instance Type:** Free
   - **Health Check Path:** `/api/health/live`
4. **Environment Variables:**

| الاسم | القيمة |
|---|---|
| `NODE_VERSION` | `22` |
| `NODE_ENV` | `production` |
| `DEMO_MODE` | `true` |
| `DB_SYNC` | `false` |
| `DB_SSL` | `true` |
| `COOKIE_SECURE` | `true` |
| `TRUST_PROXY` | `2` |
| `PAYMENT_PROVIDER` | `mock` |
| `DATABASE_URL` | connection string من Neon |
| `JWT_ACCESS_SECRET` | نص عشوائي طويل (شوف تحت) |
| `PAYMENT_SIGNING_SECRET` | نص عشوائي تاني |
| `FRONTEND_ORIGIN` | هتحطه في الخطوة ٥ |
| `PUBLIC_API_URL` | هتحطه في الخطوة ٥ |

لتوليد نص عشوائي في PowerShell (شغّله مرتين، واحد لكل سر):

```powershell
$b = New-Object byte[] 48; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); [Convert]::ToBase64String($b)
```

5. اضغط **Create Web Service**. أول deploy بياخد كام دقيقة، وبيبني الجداول لوحده بالـ migrations. لما يبقى **Live** افتح `https://<اسم-الخدمة>.onrender.com/api/health/live` ولازم يرجع `ok`.

## الخطوة ٤: بيانات الديمو

من جهازك، في فولدر `backend` (بعد ما الـ API يبقى Live):

```powershell
$env:DATABASE_URL = "<connection string من Neon>"
$env:DB_SSL = "true"
$env:DB_SYNC = "false"
$env:SEED_PASSWORD = "<باسورد قوي تختاره لحسابات الديمو>"
npm run seed
```

ده بيعمل الغرف والحسابات التجريبية (`admin@x.com`, `reception@x.com`, `housekeeping@x.com`, `maintenance@x.com`, `guest@x.com`) كلهم بالباسورد اللي اخترته. اقفل الـ terminal بعدها عشان المتغيرات تتمسح.

## الخطوة ٥: الواجهة (Netlify)

1. افتح `netlify.toml` في جذر المشروع، وغيّر `grandroyal-api.onrender.com` في سطر `to = ...` لو اسم خدمتك على Render مختلف. اعمل commit وpush.
2. سجّل في netlify.com بحساب GitHub، **Add new site → Import an existing project**، واختار الريبو والـ Branch `feature/backend`. الإعدادات هتتقرا من `netlify.toml` لوحدها.
3. بعد ما يخلّص هتاخد رابط زي `https://xxxx.netlify.app`. (تقدر تغيّر الاسم من Site settings.)
4. ارجع Render → الخدمة → Environment وحط:
   - `FRONTEND_ORIGIN` = `https://xxxx.netlify.app`
   - `PUBLIC_API_URL` = `https://xxxx.netlify.app/api`

   وسيب Render يعمل redeploy.

## الخطوة ٦ (اختياري): شات Royal

مفتاح مجاني من console.groq.com، وحط في Render:

| الاسم | القيمة |
|---|---|
| `LLM_BASE_URL` | `https://api.groq.com/openai/v1` |
| `LLM_MODEL` | `openai/gpt-oss-120b` |
| `LLM_API_KEY` | مفتاحك |

## الخطوة ٧: جرّب

1. افتح رابط Netlify، واستنى لحد ما الـ API يصحى (حتى دقيقة أول مرة).
2. سجّل دخول بـ `guest@x.com` والباسورد اللي اخترته، واحجز غرفة وادفع بصفحة الدفع التجريبي.
3. سجّل كاستقبال: check-in ثم check-out.
4. كأدمن: جرّب الغرف والتقارير والموظفين.
5. جرّب Royal لو ضبطت الخطوة ٦.

## لو حصلت مشكلة

- **الدخول بيفشل أو بتظهر 502 أول مرة:** الـ API لسه بيصحى. استنى دقيقة وأعد المحاولة.
- **Render مش بيشتغل (Deploy failed):** افتح Logs. لو كتب `Unsafe production configuration` فمتغير ناقص من الجدول فوق.
- **الصفحات كلها بتعمل 404 عند التحديث:** تأكد إن `netlify.toml` اتحط في جذر الريبو.
- **"نسيت الباسورد":** من غير SMTP الرابط بيتطبع في Logs على Render بس. لو عايز إيميل حقيقي ضيف `SMTP_HOST` وباقي متغيرات SMTP.
- **الداتا اختفت بعد فترة:** تأكد إن Neon لسه شغال ومكمّلتش الحد الشهري.
