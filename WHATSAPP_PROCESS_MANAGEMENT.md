# إدارة عمليات Chrome في تطبيق WhatsApp Chatbot

## نظرة عامة

تم تحسين تطبيق WhatsApp chatbot لإدارة أفضل لعمليات Chrome، مع إضافة timeout تلقائي، تنظيف العمليات القديمة، واستخدام PM2 كمدير للعمليات.

## التحسينات المضافة

### 1. Timeout تلقائي لإغلاق عمليات Chrome

تم إضافة آلية timeout لإغلاق عمليات Chrome تلقائياً بعد فترة من عدم النشاط:

- **الوقت الافتراضي**: ساعتان (7200000 مللي ثانية)
- **قابل للتخصيص**: يمكن تعديله عبر متغير البيئة `WHATSAPP_INACTIVITY_TIMEOUT`
- **تتبع النشاط**: يتم تحديث آخر وقت نشاط عند:
  - استقبال رسالة
  - إرسال رسالة
  - اتصال العميل جاهز
  - الوصول إلى حالة العميل

#### إعداد Timeout

```bash
# في ملف .env أو ecosystem.config.cjs
WHATSAPP_INACTIVITY_TIMEOUT=7200000  # 2 hours (default)
```

### 2. تنظيف العمليات القديمة

#### التنظيف الدوري
- يتم فحص العمليات القديمة كل **30 دقيقة** افتراضياً
- يمكن تعديل الفترة عبر `WHATSAPP_CLEANUP_INTERVAL`

#### ما يتم تنظيفه:
- **العمليات المعلقة**: العمليات التي لا تحتوي على معلومات بعد 24 ساعة
- **العمليات الميتة (Zombie)**: المتصفحات التي لم تعد متصلة
- **العمليات اليتيمة**: عمليات Chrome التي لا ترتبط بأي عميل نشط

#### إعداد التنظيف

```bash
# في ملف .env أو ecosystem.config.cjs
WHATSAPP_CLEANUP_INTERVAL=1800000  # 30 minutes (default)
```

### 3. تحسينات PM2

تم تحسين إعدادات PM2 في `ecosystem.config.cjs`:

#### الميزات المضافة:
- **kill_timeout**: 30 ثانية للسماح بإغلاق عمليات Chrome بشكل صحيح
- **wait_ready**: انتظار جاهزية التطبيق قبل اعتباره متصلاً
- **max_restarts**: حد أقصى 10 إعادة تشغيل في الدقيقة
- **min_uptime**: 10 ثوانٍ كحد أدنى للاستقرار
- **restart_delay**: تأخير 4 ثوانٍ قبل إعادة التشغيل
- **exp_backoff_restart_delay**: إعادة تشغيل تدريجية

#### استخدام PM2

```bash
# بدء التطبيق
pm2 start ecosystem.config.cjs

# إعادة تحميل (graceful reload)
pm2 reload ecosystem.config.cjs

# إيقاف التطبيق
pm2 stop ecosystem.config.cjs

# مراقبة الحالة
pm2 status
pm2 logs chatbot-backend

# مراقبة في الوقت الفعلي
pm2 monit
```

### 4. Graceful Shutdown

تم إضافة إغلاق متدرج لجميع العمليات:

1. إغلاق جميع عمليات WhatsApp (بما في ذلك Chrome)
2. إغلاق اتصالات Socket.io
3. قطع اتصال قاعدة البيانات
4. إغلاق خادم HTTP

#### وقت الانتظار:
- **30 ثانية** للعمليات العادية
- إجبار الإغلاق بعد 30 ثانية إذا لم تكتمل العملية

## متغيرات البيئة

### للإنتاج

```bash
# Timeout settings
WHATSAPP_INACTIVITY_TIMEOUT=7200000        # 2 hours
WHATSAPP_CLEANUP_INTERVAL=1800000          # 30 minutes

# WhatsApp session path
WHATSAPP_SESSION_PATH=./sessions/whatsapp

# Other settings
NODE_ENV=production
PORT=5050
```

## مراقبة العمليات

### عرض معلومات العملاء النشطين

يمكنك إضافة endpoint للتحقق من حالة العملاء:

```javascript
// في routes
app.get('/api/v1/whatsapp/clients', (req, res) => {
  const metadata = whatsappService.getClientsMetadata();
  res.json({ clients: metadata });
});
```

### سجلات PM2

```bash
# عرض السجلات
pm2 logs chatbot-backend

# عرض الأخطاء فقط
pm2 logs chatbot-backend --err

# تنظيف السجلات
pm2 flush
```

## استكشاف الأخطاء

### عمليات Chrome المتراكمة

إذا لاحظت تراكم عمليات Chrome:

```bash
# البحث عن عمليات Chrome المتعلقة بـ WhatsApp
ps aux | grep -E 'chrome|chromium' | grep -E 'wwebjs|whatsapp'

# قتل عملية معينة (استخدم بحذر)
kill -9 <PID>
```

### إعادة تشغيل التطبيق

```bash
# إعادة تشغيل عبر PM2
pm2 restart chatbot-backend

# إعادة تحميل (بدون توقف)
pm2 reload chatbot-backend
```

### تنظيف الجلسات القديمة

```bash
# حذف جلسات WhatsApp القديمة
rm -rf backend/sessions/whatsapp/session-*
```

## أفضل الممارسات

1. **استخدام PM2**: استخدم دائماً PM2 في الإنتاج لإدارة العملية
2. **مراقبة الذاكرة**: راقب استخدام الذاكرة (`pm2 monit`)
3. **السجلات**: راجع السجلات بانتظام للتحقق من الأخطاء
4. **النسخ الاحتياطي**: احفظ جلسات WhatsApp بشكل دوري
5. **المراقبة**: راقب عدد عمليات Chrome لضمان عدم تراكمها

## ملاحظات

- يتم إغلاق عمليات Chrome تلقائياً بعد 2 ساعة من عدم النشاط
- التنظيف الدوري يعمل كل 30 دقيقة
- PM2 يدير إعادة التشغيل تلقائياً في حالة الأخطاء
- يتم حفظ حالة جميع العملاء عند إعادة التشغيل

## الدعم

للمساعدة أو الإبلاغ عن المشاكل، راجع ملفات السجل:
- `./logs/backend-error.log`
- `./logs/backend-out.log`


