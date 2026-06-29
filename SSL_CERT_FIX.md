# 🔒 حل مشكلة ERR_CERT_AUTHORITY_INVALID لـ karim.e.anmka.com

## 🔍 المشكلة
عند فتح `karim.e.anmka.com` في المتصفح، تظهر رسالة:
```
ERR_CERT_AUTHORITY_INVALID
Your connection is not private
```

## 📋 السبب
الشهادة المستخدمة هي **Cloudflare Origin Certificate**، وهذه الشهادات:
- ✅ صالحة للاتصال بين Cloudflare والسيرفر
- ❌ **غير موثوقة من المتصفحات** (ليست معتمدة في root certificates)
- ❌ تظهر فقط عندما تصل للموقع مباشرة (بدون Cloudflare Proxy)

## ✅ الحل الأول: استخدام Cloudflare Proxy (مُوصى به)

إذا كان الدومين يمر عبر Cloudflare (وهذا هو الحال)، يجب التأكد من:

### الخطوة 1: تفعيل Cloudflare Proxy
1. اذهب إلى [Cloudflare Dashboard](https://dash.cloudflare.com)
2. اختر الدومين `anmka.com`
3. اذهب إلى **DNS** → **Records**
4. تأكد من أن الـ Wildcard record (`*`) لديه **Orange Cloud** (Proxy) مفعّل:
   ```
   Type: A
   Name: *
   Content: 77.237.232.181
   Proxy status: 🟠 Proxied (Orange Cloud ON)
   ```

### الخطوة 2: إعدادات SSL في Cloudflare
1. اذهب إلى **SSL/TLS** → **Overview**
2. اختر **Full** (ليس "Full (strict)" لأن Origin Certificate غير موثوق من المتصفحات):
   ```
   SSL/TLS encryption mode: Full
   ```
3. اذهب إلى **Edge Certificates**
4. تأكد من تفعيل:
   - ✅ Always Use HTTPS
   - ✅ Automatic HTTPS Rewrites

### الخطوة 3: التحقق
بعد التعديلات، جرب:
```bash
curl -I https://karim.e.anmka.com
```

يجب أن ترى header `cf-ray:` مما يعني أن Cloudflare يعمل.

---

## ✅ الحل الثاني: استخدام Let's Encrypt Certificate (إذا كنت تريد الوصول المباشر)

إذا كنت تريد الوصول للموقع مباشرة بدون Cloudflare، تحتاج لشهادة من Let's Encrypt:

### الخطوة 1: الحصول على Wildcard Certificate

**ملاحظة:** هذا يتطلب إضافة DNS TXT record، لذا تأكد من إمكانية تعديل DNS:

```bash
# طلب شهادة Wildcard لـ *.e.anmka.com
sudo certbot certonly --manual --preferred-challenges=dns \
  -d "e.anmka.com" \
  -d "*.e.anmka.com" \
  --email your-email@example.com \
  --agree-tos \
  --manual-public-ip-logging-ok
```

Certbot سيعطيك قيمة TXT record يجب إضافتها في DNS:
```
Type: TXT
Name: _acme-challenge.e.anmka.com
Value: [القيمة التي يعطيك إياها Certbot]
```

بعد إضافة الـ TXT record، انتظر بضع دقائق ثم اضغط Enter في Certbot.

### الخطوة 2: تحديث Nginx Configuration

بعد الحصول على الشهادة، عدّل ملف nginx:

```bash
sudo nano /etc/nginx/conf.d/workflow.anmka.com.conf
```

ابحث عن server block الخاص بـ `*.e.anmka.com` وغيّر مسارات الشهادة:

```nginx
ssl_certificate     /etc/letsencrypt/live/e.anmka.com/fullchain.pem;
ssl_certificate_key /etc/letsencrypt/live/e.anmka.com/privkey.pem;
```

### الخطوة 3: إعادة تحميل Nginx

```bash
sudo nginx -t && sudo systemctl reload nginx
```

### الخطوة 4: Auto-renewal

Let's Encrypt certificates صالحة لمدة 90 يوم فقط. Auto-renewal موجود تلقائياً، لكن تأكد:

```bash
sudo certbot renew --dry-run
```

---

## 🆘 استكشاف الأخطاء

### المشكلة: لا يزال الخطأ يظهر بعد تفعيل Cloudflare Proxy

**الحل:**
1. انتظر بضع دقائق لـ DNS propagation
2. امسح cache المتصفح (Ctrl+Shift+Delete)
3. جرب متصفح آخر أو وضع Incognito
4. تأكد من أن SSL Mode في Cloudflare هو "Full" (ليس "Full (strict)")

### المشكلة: Cloudflare Error 526

**السبب:** Cloudflare لا يثق بالشهادة على السيرفر

**الحل:**
- تأكد من استخدام Cloudflare Origin Certificate
- أو غيّر SSL Mode إلى "Full" بدلاً من "Full (strict)"

### المشكلة: لا أستطيع إضافة DNS TXT Record

إذا كنت تستخدم Cloudflare، يمكنك إضافة TXT record من Dashboard:
1. اذهب إلى **DNS** → **Records**
2. اضغط **Add record**
3. اختر Type: **TXT**
4. Name: `_acme-challenge.e.anmka.com`
5. Content: [القيمة من Certbot]

---

## 📊 التحقق من الحالة الحالية

```bash
# التحقق من الشهادة الحالية
sudo openssl x509 -in /home/adminanmkavps/conf/web/workflow.anmka.com/ssl/cloudflare-origin.pem -text -noout | grep -A 2 "Subject Alternative Name"

# اختبار الاتصال
curl -I https://karim.e.anmka.com

# التحقق من DNS
dig karim.e.anmka.com
```

---

## 💡 التوصية

**استخدم الحل الأول (Cloudflare Proxy)** لأنه:
- ✅ أسهل وأسرع
- ✅ SSL تلقائي مجاني
- ✅ CDN وحماية DDoS
- ✅ لا حاجة لتجديد الشهادات
- ✅ يعمل مع جميع الـ subdomains تلقائياً

