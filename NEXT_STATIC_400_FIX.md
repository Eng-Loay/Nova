# إصلاح خطأ 400 على ملفات _next/static و تحذيرات Preload

## الأخطاء

1. **400 Bad Request** على:
   - `/_next/static/css/07decfda7f181e49.css`
   - `/_next/static/chunks/webpack-*.js`
   - `/_next/static/chunks/pages/*.js`
   - إلخ.

2. **تحذيرات Preload** (ليست أخطاء):
   - "The resource ... was preloaded using link preload but not used within a few seconds"
   - تظهر للخطوط (woff2) وأحياناً لـ Facebook Pixel.

---

## سبب 400 المحتمل

- عدم تمرير الهيدرات الصحيحة من Apache إلى Next.js (مثل `X-Forwarded-Proto`, `Host`).
- أو قواعد **ModSecurity** تمنع طلبات تحتوي على أنماط معينة في المسار.
- أو **Cloudflare** (إن كان الموقع خلفه) يعيد 400 لبعض الطلبات (WAF أو إعدادات).

---

## ما تم تطبيقه في Apache

في `apache-ssl-config.conf`:

1. **هيدرات التوجيه:**
   - `RequestHeader set X-Forwarded-Proto "https"`
   - `RequestHeader set X-Forwarded-Port "443"`
   - حتى تعرف Next.js أن الطلب الأصلي عبر HTTPS.

2. **تمرير صريح لملفات Next.js الثابتة:**
   - `ProxyPass /_next/static/ http://localhost:3033/_next/static/`
   - `ProxyPassReverse /_next/static/ http://localhost:3033/_next/static/`
   - لضمان أن طلبات `/_next/static/*` تصل لـ Next.js بدون تغيير يسبب 400.

3. **حد أقصى لطول السطر:**
   - `LimitRequestLine 8190`
   - لتجنب رفض طلبات ذات URLs طويلة.

---

## خطواتك بعد التعديل

1. **تفعيل mod_headers (إن لم يكن مفعّلاً):**
   ```bash
   sudo a2enmod headers
   sudo systemctl reload apache2
   ```

2. **إعادة تحميل Apache:**
   ```bash
   sudo systemctl reload apache2
   ```
   أو
   ```bash
   sudo apachectl configtest && sudo systemctl reload apache2
   ```

3. **إذا استمر 400 – التحقق من ModSecurity:**
   - إن كنت تستخدم ModSecurity، جرّب استثناء مسار `/_next/` من القواعد أو تعطيل القواعد التي تمنع طلبات ثابتة.
   - أو مؤقتاً تعطيل ModSecurity لهذا الـ VirtualHost للتأكد أن السبب منه.

4. **إذا الموقع خلف Cloudflare:**
   - جرّب تعطيل "Auto Minify" و "Rocket Loader" مؤقتاً.
   - راجع قواعد WAF/Firewall واستثناءات `/_next/static/*` إن لزم.

---

## تحذيرات Preload (الخطوط و Facebook)

- هذه **تحذيرات** من المتصفح وليست سبب تعطّل الصفحة.
- المعنى: تمت إضافة المورد بـ `link rel="preload"` لكنه لم يُستخدم خلال ثوانٍ (مثلاً الخط يُحمّل لاحقاً أو Facebook Pixel لا يُحقن فوراً).
- يمكن تقليل التحذيرات بـ:
  - استخدام `preload` فقط للموارد التي تُستخدم في أول رسم للصفحة.
  - أو إزالة/تأجيل preload للخطوط أو سكربتات الطرف الثالث إن لم تكن ضرورية فوق الطية.

لا تحتاج عادةً إلى إصلاح عاجل ما دامت الصفحة تعمل.
