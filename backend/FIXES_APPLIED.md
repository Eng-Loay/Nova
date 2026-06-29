# إصلاحات تطبيق تدفق الطلب

## المشاكل التي تم إصلاحها

### 1. البوت لا يكتشف "أكد الطلب" بشكل صحيح
**المشكلة**: عندما يقول العميل "لا شكرا اكد الطلب"، البوت لا يكتشف التأكيد.

**الحل**:
- تحسين منطق اكتشاف التأكيد ليشمل:
  - "أكد الطلب"
  - "أكمل الطلب"
  - "أكمل"
  - "صحيح"
  - "صح"
- تحسين prompt AI ليفهم "لا شكرا اكد الطلب" كتأكيد

### 2. البوت لا يرسل رقم الطلب للعميل
**المشكلة**: بعد إنشاء الطلب، البوت لا يرسل رقم الطلب للعميل.

**الحل**:
- تحسين منطق إرسال رسالة التأكيد
- التأكد من أن رسالة التأكيد تحتوي على رقم الطلب
- إرجاع رسالة التأكيد بدلاً من رسالة AI العادية

### 3. البوت لا يرسل الطلب للنظام (Webhook)
**المشكلة**: بعد إنشاء الطلب، البوت لا يرسل webhook للنظام.

**الحل**:
- إضافة إرسال webhook تلقائياً بعد إنشاء الطلب
- التأكد من أن webhook يحتوي على بيانات الطلب الكاملة وصورة المنتج

### 4. البوت لا يرد أحياناً
**المشكلة**: في بعض الأحيان يحتاج إرسال رسالتين للبوت حتى يرد.

**الحل**:
- تحسين معالجة الأخطاء
- إضافة logging أفضل لتتبع المشاكل
- التأكد من أن البوت يرد دائماً حتى لو فشل إنشاء الطلب

## التعديلات المطبقة

### 1. تحسين اكتشاف التأكيد
```javascript
// تحسين الكلمات المفتاحية لاكتشاف التأكيد
explicitConfirmation = messageLower.includes('أكد') || 
                       messageLower.includes('أكدلي') || 
                       messageLower.includes('تأكيد') ||
                       messageLower.includes('أكد الطلب') ||  // جديد
                       messageLower.includes('أكمل الطلب') ||  // جديد
                       messageLower.includes('أكمل') ||  // جديد
                       messageLower.includes('نعم') ||
                       messageLower.includes('تمام') ||
                       messageLower.includes('موافق') ||
                       messageLower.includes('صحيح') ||  // جديد
                       messageLower.includes('صح');  // جديد
```

### 2. تحسين prompt AI
```javascript
// تحسين prompt AI ليفهم "لا شكرا اكد الطلب" كتأكيد
const confirmationCheckPrompt = `رسالة العميل: "${message}"

هل هذه الرسالة تعني تأكيد أو موافقة على الطلب؟ أجب بـ "نعم" فقط إذا كانت الرسالة تعني التأكيد أو الموافقة، أو "لا" إذا كانت لا تعني ذلك.

أمثلة على التأكيد:
- "أكد"، "أكدلي"، "أكد الطلب"، "أكمل الطلب"، "نعم"، "تمام"، "موافق"، "صحيح"، "صح"، "أوكي"، "ok"، "yes"
- "لا شكرا اكد الطلب" = نعم (تأكيد)  // جديد
- "أكمل" = نعم (تأكيد)  // جديد
- أي طريقة أخرى تعبر عن الموافقة أو التأكيد

أجب بـ "نعم" أو "لا" فقط:`;
```

### 3. تحسين إرسال رسالة التأكيد
```javascript
// إرجاع رسالة التأكيد بدلاً من رسالة AI العادية
const confirmationMessage = await prisma.message.findFirst({
  where: {
    conversationId: conversation.id,
    role: 'ASSISTANT',
    metadata: {
      contains: `"orderId":"${createdOrder.id}"`
    }
  },
  orderBy: { createdAt: 'desc' }
});

const finalMessage = confirmationMessage 
  ? confirmationMessage.content 
  : updatedMessage;

return {
  success: true,
  conversationId: conversation.id,
  message: finalMessage,  // رسالة التأكيد مع رقم الطلب
  tokens: tokensUsed,
  cached: false,
  chunksUsed,
  responseTime,
  orderCreated: true,
  orderNumber: createdOrder.orderNumber
};
```

### 4. تحسين معالجة الأخطاء
```javascript
// إذا فشل إنشاء الطلب ولكن المستخدم أكد، أرسل رسالة خطأ مفيدة
if (explicitConfirmation) {
  const errorMessage = `عذراً، حدث خطأ في إنشاء الطلب. يرجى المحاولة مرة أخرى أو التواصل مع خدمة العملاء.\n\n${assistantMessage}`;
  
  // Save error message
  await prisma.message.create({
    data: {
      conversationId: conversation.id,
      role: 'ASSISTANT',
      content: errorMessage,
      metadata: JSON.stringify({ type: 'order_creation_error', error: orderError.message })
    }
  });
  
  return {
    success: true,
    conversationId: conversation.id,
    message: errorMessage,
    tokens: tokensUsed,
    cached: false,
    chunksUsed,
    responseTime,
    orderCreated: false,
    error: orderError.message
  };
}
```

## النتيجة المتوقعة

بعد تطبيق هذه الإصلاحات:

1. ✅ البوت يكتشف "أكد الطلب" بشكل صحيح
2. ✅ البوت يرسل رقم الطلب للعميل فوراً بعد إنشاء الطلب
3. ✅ البوت يرسل webhook للنظام مع بيانات الطلب وصورة المنتج
4. ✅ البوت يرد دائماً حتى لو فشل إنشاء الطلب

## كيفية الاختبار

1. أرسل صورة منتج للبوت
2. اطلب المنتج وأرسل بيانات الشحن
3. عندما يعرض البوت ملخص التأكيد، اكتب "أكد الطلب" أو "لا شكرا اكد الطلب"
4. تحقق من:
   - البوت يكتشف التأكيد
   - يتم إنشاء الطلب في قاعدة البيانات
   - يتم إرسال webhook للنظام
   - البوت يرسل رسالة تأكيد مع رقم الطلب

## ملاحظات

- تأكد من أن webhooks نشطة ومشتركة في حدث `order.created`
- تحقق من السجلات (logs) لمزيد من التفاصيل
- إذا استمرت المشكلة، تحقق من أن `extractOrderInfo` يعيد بيانات صحيحة


