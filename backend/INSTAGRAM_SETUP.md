# إعداد Instagram بدون مراجعة الأذونات (App Review)

## الحل: استخدام التطبيق التجريبي (Test App)

التطبيقات التجريبية تمنح **جميع الصلاحيات** لأدمن التطبيق بدون الحاجة لطلب مراجعة (App Review).

---

## الخطوات:

### 1. إنشاء التطبيق التجريبي
1. ادخل على [Meta for Developers](https://developers.facebook.com/apps)
2. اختر تطبيقك الحالي
3. من القائمة المنسدلة أعلى الصفحة (اسم التطبيق) → **Create Test App**
4. أدخل اسم للتطبيق التجريبي (مثلاً: Workflow Chatbot Test)
5. اضغط Create

### 2. نسخ بيانات التطبيق التجريبي
- افتح التطبيق التجريبي الجديد
- من **Settings** → **Basic** انسخ:
  - **App ID**
  - **App Secret** (اضغط Show)

### 3. إعداد الويبهوك للتطبيق التجريبي
1. من القائمة الجانبية: **Messenger** → **Settings**
2. في Webhooks اضغط **Add Callback URL**
3. أدخل نفس الرابط الحالي: `https://workflow.anmka.com/chatbot-api/api/v1/channels/facebook/webhook`
4. Verify Token: نفس القيمة في `.env` (مثلاً `anmka_instagram_verify_2024`)
5. Subscribe to: `messages`, `messaging_postbacks`, `message_echoes`

### 4. تحديث ملف .env
استبدل بيانات التطبيق القديم بالتطبيق التجريبي:

```env
FACEBOOK_APP_ID=App_ID_الجديد_من_التطبيق_التجريبي
FACEBOOK_APP_SECRET=App_Secret_الجديد_من_التطبيق_التجريبي
```

### 5. إعادة تشغيل الخدمة
```bash
pm2 restart chatbot-backend
```

### 6. إعادة ربط الانستجرام
1. من لوحة التحكم: اقطع اتصال الانستجرام
2. أعد الربط من جديد (سيستخدم التطبيق التجريبي الآن)
3. وافق على الأذونات عند الطلب

---

## ملاحظات مهمة

- التطبيق التجريبي **يرث** المنتجات (Messenger, Instagram) من التطبيق الأصلي
- يعمل فقط مع حسابات لها دور في التطبيق (Admin, Developer, Tester)
- للتطبيق على عملاء آخرين لاحقاً ستحتاج App Review للتطبيق الأصلي
- تم تحسين OAuth للحصول على توكن طويل المدى وضمان الصلاحيات الكاملة
