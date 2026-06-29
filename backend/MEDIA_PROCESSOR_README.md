# Universal Media Processor Service

## نظرة عامة

خدمة عامة لمعالجة الوسائط (صور، صوت، ملفات) تعمل على جميع القنوات (Facebook, WhatsApp, وأي قنوات مستقبلية). تم إنشاؤها لضمان تطبيق نفس الإعدادات والميزات على جميع القنوات.

## الميزات المدعومة

### ✅ الصور (Images)
- تحليل الصور باستخدام AI (GPT-4 Vision)
- دعم جميع أنواع الصور (JPEG, PNG, GIF, WebP)
- تحويل تلقائي إلى base64 data URL عند الحاجة

### ✅ الصوت (Audio/Voice)
- تحويل الرسائل الصوتية إلى نص (Speech-to-Text)
- دعم أنواع الصوت المختلفة (MP3, WAV, OGG, WebM, Opus, M4A)
- دعم WhatsApp voice messages (PTT)

### ✅ الملفات (Files)
- استقبال الملفات من جميع القنوات
- تسجيل معلومات الملفات للمرجع

## القنوات المدعومة

### Facebook Messenger
- ✅ معالجة الصور
- ✅ معالجة الصوت
- ✅ إرسال ردود صوتية

### WhatsApp
- ✅ معالجة الصور (جديد)
- ✅ معالجة الرسائل الصوتية (جديد)
- ✅ إرسال ردود صوتية

### قنوات مستقبلية
- أي قناة جديدة ستحصل تلقائياً على نفس الميزات

## البنية

```
src/services/
├── media-processor.service.js  # الخدمة العامة الجديدة
├── facebook.service.js         # محدث لاستخدام الخدمة العامة
├── whatsapp.service.js         # محدث لاستخدام الخدمة العامة
└── ai.service.js              # يستخدم لتحليل الصور وتحويل الصوت
```

## الاستخدام

### في خدمة القناة

```javascript
import { mediaProcessorService } from './media-processor.service.js';

// استخراج المرفقات من الرسالة
const attachments = mediaProcessorService.extractAttachments(message, CHANNEL_TYPES.WHATSAPP);

// دالة تحميل المرفقات (خاصة بالقناة)
const downloadAttachment = async (attachment) => {
  // تحميل المرفق من القناة
  const media = await message.downloadMedia();
  return Buffer.from(media.data, 'base64');
};

// معالجة المرفقات
const result = await mediaProcessorService.processAttachments({
  company,
  attachments,
  messageText: message.body,
  channelType: CHANNEL_TYPES.WHATSAPP,
  downloadAttachment,
});

// استخدام النص المعالج
const processedMessage = result.processedMessage;
```

## المزايا

1. **كود موحد**: نفس الكود يعمل على جميع القنوات
2. **صيانة أسهل**: تحديث واحد يطبق على جميع القنوات
3. **إضافة قنوات جديدة**: أي قناة جديدة تحصل تلقائياً على جميع الميزات
4. **اختبار أسهل**: اختبار واحد يغطي جميع القنوات

## ملاحظات

- الصور يتم تحليلها تلقائياً باستخدام GPT-4 Vision
- الرسائل الصوتية يتم تحويلها تلقائياً إلى نص
- إذا فشلت معالجة الوسائط، يستمر النظام بالنص الأصلي

## التغييرات التي تمت

### WhatsApp Service
- ✅ إضافة دعم معالجة الصور
- ✅ إضافة دعم معالجة الرسائل الصوتية
- ✅ استخدام الخدمة العامة بدلاً من الكود المخصص

### Facebook Service
- ✅ استخدام الخدمة العامة بدلاً من الكود المكرر
- ✅ الحفاظ على جميع الميزات الموجودة

### Media Processor Service (جديد)
- ✅ خدمة عامة لمعالجة جميع أنواع الوسائط
- ✅ دعم Facebook و WhatsApp
- ✅ قابل للتوسع لأي قناة جديدة

## الاختبار

للاختبار:
1. أرسل صورة من Facebook - يجب أن يتم تحليلها
2. أرسل صورة من WhatsApp - يجب أن يتم تحليلها (جديد)
3. أرسل رسالة صوتية من Facebook - يجب أن تتحول إلى نص
4. أرسل رسالة صوتية من WhatsApp - يجب أن تتحول إلى نص (جديد)

