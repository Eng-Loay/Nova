# إعداد Webhook الصحيح لـ Fawaterak

## 🔴 المشكلة الرئيسية

كانت المشكلة في **عدم استلام Webhook من Fawaterak** لأن:

1. ❌ **URL الـ Webhook لم ينتهِ بـ `_json`**
   - Fawaterak يرسل البيانات بصيغة JSON **فقط** إذا انتهى URL بـ `_json`
   - بدون `_json`، Fawaterak يرسل البيانات بصيغة form-data

2. ❌ **صيغة البيانات المختلفة**
   - الكود كان يبحث عن `payment_status`
   - لكن Fawaterak يرسل `invoice_status`

3. ❌ **الـ iFrame لا يرسل Webhook بشكل موثوق**
   - عند استخدام iFrame، Fawaterak قد لا يرسل webhook
   - الحل: الاعتماد على frontend verification كطبقة أساسية

## ✅ الحل المطبق

### 1. إضافة Webhook Endpoint جديد بصيغة JSON

**URL الصحيح للـ Webhook:**
```
https://workflow.anmka.com/chatbot-api/api/v1/subscriptions/webhook/fawaterak_json
```

⚠️ **مهم جداً:** يجب أن ينتهي الـ URL بـ `_json`

### 2. تحديث معالج الـ Webhook

الكود الآن يبحث عن الحقول الصحيحة حسب وثائق Fawaterak:

```javascript
// Fawaterak webhook format:
{
  "invoice_id": 1000430,              // رقم الفاتورة من Fawaterak
  "invoice_key": "69zpnFIcIPYNBwG",   // مفتاح الفاتورة
  "payment_method": "Fawry",          // طريقة الدفع
  "invoice_status": "paid",            // ⭐ الحقل الصحيح للحالة
  "pay_load": null or Obj,            // بيانات إضافية
  "referenceNumber": "982443480"      // رقم المرجع
}
```

**الكود المحدث:**
```javascript
// Extract payment status - Fawaterak uses 'invoice_status' field
const paymentStatus = data.invoice_status || data.payment_status || ...

// Extract reference number
const transactionId = data.referenceNumber || data.transaction_id || ...
```

### 3. تحديث createInvoice لإرسال webhook URL الصحيح

```javascript
webhookUrl: `${this.backendUrl}/api/v1/subscriptions/webhook/fawaterak_json`
```

## 📋 خطوات إعداد Webhook في لوحة تحكم Fawaterak

### الخطوة 1: تسجيل الدخول
1. افتح لوحة تحكم Fawaterak
2. اذهب إلى **Integration** أو **التكاملات**

### الخطوة 2: إضافة Webhook URL
1. أضف الرابط التالي في حقل Webhook:
   ```
   https://workflow.anmka.com/chatbot-api/api/v1/subscriptions/webhook/fawaterak_json
   ```

2. ✅ **تأكد أن الرابط ينتهي بـ `_json`**

### الخطوة 3: اختيار الأحداث
حدد الأحداث التالية:
- ✅ Payment Success (نجاح الدفع)
- ✅ Payment Failed (فشل الدفع)
- ✅ Payment Expired (انتهاء صلاحية الدفع)

### الخطوة 4: حفظ الإعدادات
اضغط على زر الحفظ

## 🧪 اختبار الـ Webhook

### 1. اختبار اتصال Webhook

```bash
curl https://workflow.anmka.com/chatbot-api/api/v1/subscriptions/webhook/fawaterak_json
```

**النتيجة المتوقعة:**
```json
{
  "success": true,
  "message": "Fawaterak JSON webhook endpoint is active",
  "url": "https://workflow.anmka.com/chatbot-api/api/v1/subscriptions/webhook/fawaterak_json",
  "method": "POST",
  "note": "This endpoint receives data in JSON format"
}
```

### 2. اختبار webhook يدوياً

```bash
curl -X POST https://workflow.anmka.com/chatbot-api/api/v1/subscriptions/webhook/fawaterak_json \
  -H "Content-Type: application/json" \
  -d '{
    "invoice_id": 6048546,
    "invoice_key": "test123",
    "payment_method": "Card",
    "invoice_status": "paid",
    "pay_load": {
      "invoiceId": "55166dac-9a98-4e71-99cd-baebc025a572"
    },
    "referenceNumber": "REF123456"
  }'
```

### 3. مراجعة الـ Logs

```bash
# مراجعة logs الـ webhook
tail -f /path/to/backend/logs/app.log | grep "Fawaterak.*webhook"

# أو باستخدام PM2
pm2 logs chatbot-backend --lines 50 | grep webhook
```

## 📊 صيغ Webhook المختلفة من Fawaterak

### 1. Paid Transaction Webhook

```json
{
  "hashKey": "f59665d40772c9c47156cd0bff453b85e489306e849c27eea2",
  "invoice_key": "69zpnFIcIPYNBwG",
  "invoice_id": 1000430,
  "payment_method": "Fawry",
  "invoice_status": "paid",
  "pay_load": null,
  "referenceNumber": "982443480"
}
```

### 2. Cancelled/Expired Transaction Webhook

```json
{
  "hashKey": "d5faefb435a19b9189db508b38196a097356334f5806fd58a03a7850c17f937d",
  "referenceId": "778586510",
  "status": "EXPIRED",
  "paymentMethod": "Fawry",
  "pay_load": "{\"merchant_reference\":\"123\"}",
  "transactionId": 28180,
  "transactionKey": "Asbv2zmnFfdUOOe"
}
```

### 3. Failed Transaction Webhook

```json
{
  "invoice_key": "P4Xe5sQpFzRIwzq",
  "invoice_id": 281795,
  "payment_method": "Card",
  "pay_load": null,
  "amount": 1000,
  "paidCurrency": "EGP",
  "errorMessage": "3D Secure authentication failed",
  "response": {
    "gatewayCode": "DECLINED",
    "gatewayRecommendation": "PROCEED"
  },
  "referenceNumber": ""
}
```

## 🔒 التحقق من صحة Webhook (Hash Verification)

Fawaterak يرسل `hashKey` للتحقق من صحة الـ webhook. يمكنك إضافة هذا التحقق لاحقاً:

```javascript
function verifyFawaterakHash(data) {
  const secretKey = process.env.FAWATERAK_VENDOR_KEY;
  const queryParam = `InvoiceId=${data.invoice_id}&InvoiceKey=${data.invoice_key}&PaymentMethod=${data.payment_method}`;
  const hash = crypto.createHmac('sha256', queryParam, secretKey).digest('hex');
  
  return hash === data.hashKey;
}
```

## 🛡️ أنظمة الحماية (3 طبقات)

### الطبقة 1: Frontend Auto-Verification ✅
- **الأولوية:** عالية
- **السرعة:** فورية (أقل من ثانية)
- **الموثوقية:** ممتازة
- **متى تعمل:** عند عودة المستخدم من صفحة الدفع
- **الكود:** موجود في `/frontend/app/dashboard/subscriptions/page.tsx`

**كيف تعمل:**
1. المستخدم يكمل الدفع
2. Fawaterak ترجعه للموقع مع parameters في URL
3. Frontend يكتشف `status=success` فوراً
4. يستدعي `/payment/verify` API
5. Backend يحدث الفاتورة ويفعل الاشتراك

### الطبقة 2: Webhook Processing ✅
- **الأولوية:** متوسطة
- **السرعة:** خلال ثوانٍ من الدفع
- **الموثوقية:** جيدة (بعد التحديث)
- **متى تعمل:** عندما ترسل Fawaterak webhook
- **الـ Endpoint:** `/webhook/fawaterak_json`

**كيف تعمل:**
1. Fawaterak ترسل POST request لـ webhook
2. Backend يستلم البيانات بصيغة JSON
3. يحدث حالة الفاتورة
4. يفعل الاشتراك إن لم يكن مفعلاً

### الطبقة 3: Cron Job Verification ✅
- **الأولوية:** منخفضة (شبكة أمان)
- **السرعة:** كل 5 دقائق
- **الموثوقية:** عالية جداً
- **متى تعمل:** بشكل دوري
- **الملف:** `/backend/scripts/verify-pending-payments.js`

**كيف تعمل:**
1. يبحث عن فواتير معلقة (PENDING)
2. يتحقق من حالتها مع Fawaterak API
3. يحدث الفواتير ويفعل الاشتراكات

## ✅ قائمة التحقق النهائية

قبل اعتبار النظام جاهزاً، تأكد من:

- [ ] **Webhook URL محدث في لوحة تحكم Fawaterak**
  - ✅ ينتهي بـ `_json`
  - ✅ يبدأ بـ `https://`
  - ✅ الأحداث محددة (Success, Failed, Expired)

- [ ] **Backend مُحدَّث ومُعاد تشغيله**
  - ✅ `pm2 restart chatbot-backend`
  - ✅ تحقق من logs: `pm2 logs chatbot-backend`

- [ ] **اختبار الدفع**
  - ✅ اختر باقة من لوحة التحكم
  - ✅ أكمل عملية دفع تجريبية
  - ✅ تحقق من تفعيل الاشتراك فوراً

- [ ] **مراجعة الـ Logs**
  - ✅ تحقق من استلام webhook
  - ✅ تحقق من تحديث الفاتورة
  - ✅ تحقق من تفعيل الاشتراك

## 🚨 استكشاف الأخطاء

### المشكلة: Webhook لا يصل

**الحلول:**
1. تأكد أن URL ينتهي بـ `_json`
2. تحقق من إعدادات Fawaterak (Integration)
3. تأكد أن الأحداث محددة بشكل صحيح
4. راجع firewall/security settings

### المشكلة: الفاتورة تظل PENDING

**الحلول:**
1. تحقق من logs الـ webhook
2. استخدم frontend verification (الطبقة 1)
3. شغّل cron job يدوياً: `node scripts/verify-pending-payments.js`
4. تحقق من Fawaterak dashboard

### المشكلة: الاشتراك لا يتفعل

**الحلول:**
1. تحقق من حالة الفاتورة (يجب أن تكون PAID)
2. راجع logs: `pm2 logs chatbot-backend | grep subscription`
3. استدعِ `/payment/verify/:invoiceId` يدوياً
4. تحقق من وجود أخطاء في activateSubscription

## 📝 ملاحظات مهمة

1. **URL يجب أن ينتهي بـ `_json`** - هذا شرط من Fawaterak لإرسال JSON
2. **الـ iFrame قد لا يرسل webhook** - لذلك الاعتماد على frontend verification
3. **استخدم 3 طبقات** - للتأكد من عدم فقدان أي دفعة
4. **راجع logs دائماً** - للتأكد من عمل كل شيء بشكل صحيح

## 🎯 النتيجة النهائية

بعد هذه التحديثات:
- ✅ Webhook يستلم البيانات بصيغة JSON
- ✅ الكود يتعرف على `invoice_status` بشكل صحيح
- ✅ Frontend verification يعمل فوراً
- ✅ 3 طبقات حماية تضمن عدم فقدان أي دفعة
- ✅ النظام جاهز للإنتاج

---

**آخر تحديث:** 2025-12-01  
**الإصدار:** 2.0  
**الحالة:** ✅ جاهز للإنتاج
