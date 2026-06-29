# ملخص الميزات الجديدة

## ✅ الميزات المطبقة

### 1. إدارة رسائل حالة الطلب المخصصة

#### قاعدة البيانات
- تم إضافة جدول `OrderStatusMessage` لحفظ الرسائل المخصصة لكل شركة
- كل شركة يمكنها تخصيص رسائل لكل حالة طلب (PENDING, PROCESSING, SHIPPED, DELIVERED, CANCELLED)

#### API Endpoints
- `GET /api/v1/order-status-messages` - الحصول على جميع الرسائل
- `GET /api/v1/order-status-messages/:status` - الحصول على رسالة حالة محددة
- `POST /api/v1/order-status-messages` - إنشاء أو تحديث رسالة
- `PUT /api/v1/order-status-messages/:id` - تحديث رسالة
- `DELETE /api/v1/order-status-messages/:id` - حذف رسالة

#### Placeholders المدعومة
في الرسائل المخصصة يمكنك استخدام:
- `{{orderNumber}}` - رقم الطلب
- `{{customerName}}` - اسم العميل
- `{{customerPhone}}` - رقم هاتف العميل
- `{{customerAddress}}` - عنوان العميل
- `{{total}}` - الإجمالي
- `{{currency}}` - العملة
- `{{items}}` - قائمة المنتجات
- `{{status}}` - حالة الطلب

#### مثال على رسالة مخصصة:
```
🆔 رقم الطلب: {{orderNumber}}

مرحباً {{customerName}} 👋

✅ تم تأكيد طلبك!

📦 المنتجات:
{{items}}

💰 الإجمالي: {{total}} {{currency}}

سيتم التواصل معك قريباً.
```

### 2. ربط API خارجي للشركات

#### قاعدة البيانات
- تم إضافة الحقول التالية في جدول `Company`:
  - `externalApiUrl` - رابط API الخارجي
  - `externalApiKey` - مفتاح API الخارجي
  - `hideSubscriptions` - إخفاء صفحة الاشتراكات (تلقائياً عند ربط API)

#### API Endpoints
- `GET /api/v1/companies/:id/external-api` - الحصول على إعدادات API الخارجي
- `PUT /api/v1/companies/:id/external-api` - تحديث إعدادات API الخارجي

#### الواجهة الأمامية
- عند ربط API خارجي، يتم إخفاء صفحة الاشتراكات تلقائياً من القائمة الجانبية
- يتم إخفاء badge الاشتراك أيضاً

## 📋 كيفية الاستخدام

### إدارة رسائل حالة الطلب

1. **إنشاء رسالة مخصصة:**
```bash
POST /api/v1/order-status-messages
{
  "status": "SHIPPED",
  "message": "🆔 رقم الطلب: {{orderNumber}}\n\nمرحباً {{customerName}} 👋\n\n🚚 تم شحن طلبك!\n\n📦 المنتجات:\n{{items}}\n\n💰 الإجمالي: {{total}} {{currency}}\n\nطلبك الآن في الطريق إليك!"
}
```

2. **تحديث رسالة موجودة:**
```bash
PUT /api/v1/order-status-messages/:id
{
  "message": "رسالة محدثة...",
  "isActive": true
}
```

### ربط API خارجي

1. **ربط API خارجي:**
```bash
PUT /api/v1/companies/:id/external-api
{
  "externalApiUrl": "https://api.example.com",
  "externalApiKey": "your-api-key"
}
```

2. **الحصول على إعدادات API:**
```bash
GET /api/v1/companies/:id/external-api
```

## 🔄 التدفق

### رسائل حالة الطلب
1. عند تغيير حالة الطلب، يتم التحقق من وجود رسالة مخصصة
2. إذا وُجدت رسالة مخصصة ونشطة، يتم استخدامها
3. إذا لم توجد، يتم استخدام الرسالة الافتراضية
4. يتم استبدال جميع الـ placeholders بالقيم الفعلية

### API الخارجي
1. عند ربط API خارجي، يتم تعيين `hideSubscriptions` تلقائياً إلى `true`
2. يتم إخفاء صفحة الاشتراكات من القائمة الجانبية
3. الشركة تصبح مستقلة تماماً

## 📝 ملاحظات

- الرسائل المخصصة لها أولوية على الرسائل الافتراضية
- يمكن تفعيل/تعطيل الرسائل المخصصة عبر حقل `isActive`
- عند حذف رسالة مخصصة، يتم العودة للرسالة الافتراضية تلقائياً
- ربط API خارجي يجعل الشركة مستقلة تماماً عن نظام الاشتراكات


