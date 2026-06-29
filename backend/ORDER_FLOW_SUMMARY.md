# ملخص تطبيق تدفق الطلب مع صورة المنتج

## ✅ التعديلات المطبقة

### 1. إرسال Webhook عند إنشاء الطلب
**الموقع**: `src/services/ai.service.js` - السطر 903-931

**ما تم إضافته**:
- بعد إنشاء الطلب، يتم إرسال webhook إلى جميع القنوات المكونة
- Webhook يحتوي على بيانات الطلب الكاملة وصورة المنتج
- يتم إرسال Webhook للحدث `order.created`

**الكود**:
```javascript
// Send webhook to all channels with order data including product image
try {
  const { deliverWebhook } = await import('../routes/webhook.routes.js');
  await deliverWebhook(companyId, 'order.created', {
    order: {
      id: createdOrder.id,
      orderNumber: createdOrder.orderNumber,
      customerName: createdOrder.customerName,
      customerEmail: createdOrder.customerEmail,
      customerPhone: createdOrder.customerPhone,
      customerAddress: createdOrder.customerAddress,
      items: orderItems,
      productImage: productImage, // Include product image
      subtotal: createdOrder.subtotal.toString(),
      tax: createdOrder.tax.toString(),
      shipping: createdOrder.shipping.toString(),
      total: createdOrder.total.toString(),
      currency: createdOrder.currency,
      status: createdOrder.status,
      notes: createdOrder.notes,
      createdAt: createdOrder.createdAt,
      channelType: channelType
    }
  });
  logger.info(`Webhook sent for order ${createdOrder.orderNumber}`);
} catch (webhookError) {
  logger.error('Error sending webhook for order:', webhookError);
  // Don't fail the order creation if webhook fails
}
```

### 2. تحسين استخراج صورة المنتج
**الموقع**: `src/services/ai.service.js` - السطر 1089-1118

**ما تم تحسينه**:
- تحسين الكود لاستخراج صورة المنتج من مصادر متعددة في metadata
- دعم أنواع مختلفة من روابط الصور (data URLs, http/https, base64)
- استخدام آخر صورة في المحادثة كصورة المنتج

**الكود**:
```javascript
// Check multiple possible image URL fields
const possibleImageUrl = metadata.imageUrl || 
                        metadata.image_url || 
                        metadata.image || 
                        metadata.mediaInfo?.url ||
                        metadata.mediaInfo?.imageUrl ||
                        metadata.mediaInfo?.analysis;

if (possibleImageUrl) {
  // Accept data URLs, http/https URLs, or base64 images
  if (typeof possibleImageUrl === 'string' && 
      (possibleImageUrl.startsWith('data:image') || 
       possibleImageUrl.startsWith('http://') || 
       possibleImageUrl.startsWith('https://') ||
       possibleImageUrl.startsWith('/') ||
       possibleImageUrl.length > 100)) { // Likely base64
    imageUrls.push(possibleImageUrl);
  }
}
```

### 3. إضافة صورة المنتج إلى الطلب
**الموقع**: `src/services/ai.service.js` - السطر 1206-1210 و 1306-1308

**ما تم إضافته**:
- إضافة صورة المنتج إلى `items[0].image` عند إنشاء الطلب
- إضافة صورة المنتج إلى `orderInfo.productImage` للاستخدام في webhook

**الكود**:
```javascript
// Add product image if found (use the most recent image)
if (imageUrls.length > 0) {
  // Use the last image (most recent) as product image
  orderInfo.productImage = imageUrls[imageUrls.length - 1];
  
  // Also add to items if not already present
  if (orderInfo.items && orderInfo.items.length > 0 && !orderInfo.items[0].image) {
    orderInfo.items[0].image = orderInfo.productImage;
  }
}
```

### 4. تحسين رسائل التأكيد
**الموقع**: `src/services/ai.service.js` - السطر 703-710 و 1382-1400

**ما تم تحسينه**:
- إضافة معلومات صورة المنتج في رسالة ملخص التأكيد
- إضافة معلومات صورة المنتج في رسالة التأكيد النهائية

**الكود**:
```javascript
// Add product image info if available
if (orderInfo.productImage) {
  confirmationSummary += `\n\n📷 **صورة المنتج:** تم استلام صورة المنتج وسيتم إرفاقها مع الطلب.`;
}
```

## 🔄 تدفق العمل الكامل

### 1. العميل يرسل صورة المنتج
```
العميل: [يرسل صورة المنتج]
البوت: [يحلل الصورة ويستجيب]
```

### 2. العميل يطلب المنتج
```
العميل: عايز قميص MATCH POINT مقاس سمول
البوت: [يستجيب ويطلب التفاصيل]
```

### 3. العميل يرسل بيانات الشحن
```
العميل: 
Kareem Faruq
٣١ مصر الجديدة القاهرة
01113988835
```

### 4. البوت يعرض ملخص التأكيد
```
✅ **ملخص الطلب للتأكيد:**

📦 **المنتجات:**
- [اسم المنتج] (1 × [السعر] EGP)

💰 **الإجمالي:** [الإجمالي] EGP

👤 **الاسم:** Kareem Faruq
☎️ **الهاتف:** 01113988835
📍 **العنوان:** ٣١ مصر الجديدة القاهرة

📷 **صورة المنتج:** تم استلام صورة المنتج وسيتم إرفاقها مع الطلب.

هل هذه البيانات صحيحة؟ إذا كانت صحيحة، اكتب "أكد" أو "أكدلي" لإتمام الطلب. ✨
```

### 5. العميل يؤكد الطلب
```
العميل: أكدلي الطلب
```

### 6. النظام ينفذ الإجراءات التالية:
1. ✅ إنشاء الطلب في قاعدة البيانات
2. ✅ إضافة صورة المنتج إلى `items[0].image`
3. ✅ إرسال webhook مع بيانات الطلب وصورة المنتج
4. ✅ إرسال رسالة تأكيد للعميل

## 📊 بنية البيانات المرسلة في Webhook

```json
{
  "event": "order.created",
  "timestamp": "2025-01-XX...",
  "data": {
    "order": {
      "id": "uuid",
      "orderNumber": "ORD-...",
      "customerName": "Kareem Faruq",
      "customerEmail": null,
      "customerPhone": "01113988835",
      "customerAddress": "٣١ مصر الجديدة القاهرة",
      "items": [
        {
          "name": "قميص MATCH POINT",
          "quantity": 1,
          "price": "450.00",
          "image": "https://example.com/product-image.jpg"
        }
      ],
      "productImage": "https://example.com/product-image.jpg",
      "subtotal": "450.00",
      "tax": "0.00",
      "shipping": "0.00",
      "total": "450.00",
      "currency": "EGP",
      "status": "PENDING",
      "notes": "طلب من WEB",
      "createdAt": "2025-01-XX...",
      "channelType": "WEB"
    }
  }
}
```

## ✅ نقاط التحقق

- [x] إرسال webhook عند إنشاء الطلب
- [x] استخراج صورة المنتج من المحادثة
- [x] إضافة صورة المنتج إلى بيانات الطلب
- [x] إرسال صورة المنتج في webhook
- [x] تحسين رسائل التأكيد

## 🧪 كيفية الاختبار

راجع ملف `TEST_ORDER_FLOW.md` للحصول على دليل اختبار مفصل خطوة بخطوة.

## 📝 ملاحظات مهمة

1. **صورة المنتج**: يتم استخراجها من آخر رسالة تحتوي على صورة في المحادثة
2. **Webhook**: يتم إرساله تلقائياً عند إنشاء الطلب، حتى لو فشل webhook لا يفشل إنشاء الطلب
3. **القنوات المدعومة**: يعمل مع جميع القنوات (WEB, WhatsApp, Facebook)
4. **التوافق**: الكود متوافق مع الكود الحالي ولا يكسر أي وظائف موجودة


