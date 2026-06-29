# إعداد OAuth لـ Facebook - دليل الإعداد

## المشكلة الشائعة
عند محاولة ربط Facebook، قد تظهر رسالة الخطأ:
> "عنوان URL محظور - فشلت محاولة إعادة التوجيه هذه لأن عنوان URL لإعادة التوجيه غير مدرج بالقائمة البيضاء في إعدادات OAuth لعميل التطبيق"

## الحل: إضافة Redirect URI في إعدادات Facebook App

### الخطوات:

1. **الدخول إلى Meta Developers:**
   - اذهب إلى: https://developers.facebook.com/apps
   - سجل الدخول بحساب Facebook

2. **اختر تطبيقك:**
   - اختر التطبيق المرتبط بـ App ID: `1199958874852170`

3. **انتقل إلى إعدادات OAuth:**
   - من القائمة الجانبية، اختر **Settings** > **Basic**
   - أو انتقل مباشرة إلى **Settings** > **Advanced** > **Security**

4. **أضف Valid OAuth Redirect URIs:**
   - في قسم **"Valid OAuth Redirect URIs"**
   - أضف الـ URI التالي:
     ```
     https://workflow.anmka.com/chatbot-api/api/v1/channels/facebook/oauth/callback
     ```
   
   **ملاحظات مهمة:**
   - يجب إضافة الـ URI بالضبط كما هو (مع https://)
   - لا تضيف `/` في النهاية
   - يمكن إضافة عدة URIs (واحد في كل سطر)

5. **حفظ التغييرات:**
   - اضغط **Save Changes**
   - قد تحتاج إلى إدخال كلمة مرور Facebook للمصادقة

6. **إعادة المحاولة:**
   - بعد إضافة الـ URI، حاول ربط Facebook مرة أخرى
   - قد يستغرق التغيير بضع دقائق حتى يتم تفعيله

## Redirect URI المستخدم حالياً:

```
https://workflow.anmka.com/chatbot-api/api/v1/channels/facebook/oauth/callback
```

## إذا كنت تستخدم نطاق مختلف:

إذا كان لديك نطاق API مختلف، تأكد من إضافة الـ URI الصحيح بناءً على `API_URL` في ملف `.env`:

```bash
# في backend/.env
API_URL=https://your-domain.com/chatbot-api
```

ثم أضف في Facebook App:
```
https://your-domain.com/chatbot-api/api/v1/channels/facebook/oauth/callback
```

## التحقق من الـ Redirect URI:

يمكنك التحقق من الـ Redirect URI المستخدم من خلال:
- التحقق من ملف `.env` في Backend
- أو من خلال سجلات Backend عند محاولة الربط

## نصائح إضافية:

1. **تأكد من أن التطبيق في وضع Production:**
   - التطبيقات في وضع Development قد تحتاج إلى إضافة المستخدمين كـ Testers

2. **الصلاحيات المطلوبة:**
   - `pages_messaging`
   - `pages_show_list`
   - `pages_manage_metadata`
   - `pages_read_engagement`
   - `instagram_basic`
   - `instagram_manage_messages`

3. **Webhook URL (للمرجع):**
   ```
   https://workflow.anmka.com/chatbot-api/webhook/facebook
   ```

4. **Verify Token:**
   ```
   anmka_fb_verify_2024
   ```

