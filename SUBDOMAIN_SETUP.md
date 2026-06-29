# ✅ إعداد Wildcard Subdomain - تم الإعداد بنجاح

## 📋 ملخص الإعدادات

تم إعداد النظام بالكامل لدعم Wildcard Subdomains تلقائياً.

### ✅ ما تم إنجازه:

1. **DNS Configuration** ✅
   - Wildcard DNS Record: `*.anmka.com` → Server IP
   - تم إضافته من قبل المستخدم

2. **Apache Configuration** ✅
   - تم تعديل `/etc/apache2/sites-available/000-default.conf`
   - دعم `ServerAlias *.anmka.com`
   - Proxy إلى Next.js على port 3033
   - Proxy للـ API على port 5050

3. **Next.js Middleware** ✅
   - تم تعديل `/frontend/middleware.ts`
   - يدعم استخراج subdomain من الـ hostname
   - يوجه subdomains تلقائياً إلى `/catalog/[slug]`

4. **Services Status** ✅
   - Next.js Frontend: ✅ Running on port 3033
   - Backend API: ✅ Running on port 5050
   - Apache: ✅ Running and configured

---

## 🔧 الإعدادات الحالية

### Apache VirtualHost
```apache
<VirtualHost *:8080>
    ServerName anmka.com
    ServerAlias *.anmka.com www.anmka.com workflow.anmka.com
    
    # Proxy to Next.js
    ProxyPass / http://localhost:3033/
    ProxyPassReverse / http://localhost:3033/
    
    # Proxy to Backend API
    ProxyPass /chatbot-api http://localhost:5050
    ProxyPassReverse /chatbot-api http://localhost:5050
</VirtualHost>
```

### Next.js Middleware Routing
- `storename.anmka.com/` → `/catalog/storename`
- `storename.anmka.com/product-id` → `/catalog/storename/product-id`
- `storename.anmka.com/about` → `/catalog/storename/about`
- `storename.anmka.com/contact` → `/catalog/storename/contact`

---

## 🧪 اختبار النظام

### 1. اختبار DNS
```bash
dig teststore.anmka.com
nslookup teststore.anmka.com
```

### 2. اختبار Apache
```bash
curl -H "Host: teststore.anmka.com" http://localhost:8080/
```

### 3. اختبار Next.js
```bash
curl -H "Host: teststore.anmka.com" http://localhost:3033/
```

### 4. اختبار من المتصفح
افتح في المتصفح:
- `http://teststore.anmka.com:8080/` (إذا كان DNS مضبوط)
- أو `http://workflow.anmka.com:8080/` (الدومين الرئيسي)

---

## 📝 ملاحظات مهمة

### SSL/HTTPS
إذا كنت تريد HTTPS على الـ subdomains:
1. احصل على Wildcard SSL Certificate:
   ```bash
   sudo certbot certonly --manual --preferred-challenges=dns \
     -d "anmka.com" -d "*.anmka.com"
   ```

2. أضف SSL config في Apache:
   ```apache
   <VirtualHost *:443>
       ServerName anmka.com
       ServerAlias *.anmka.com
       SSLEngine on
       SSLCertificateFile /etc/letsencrypt/live/anmka.com/fullchain.pem
       SSLCertificateKeyFile /etc/letsencrypt/live/anmka.com/privkey.pem
       # ... rest of config
   </VirtualHost>
   ```

### Cloudflare (مفضل)
إذا كنت تستخدم Cloudflare:
- Wildcard SSL يعمل تلقائياً
- فعّل Proxy (Orange Cloud) على الـ Wildcard record
- SSL/TLS Mode: Full or Full (strict)

---

## 🔍 Troubleshooting

### المشكلة: Subdomain لا يعمل
**الحل:**
1. تأكد من DNS propagation:
   ```bash
   dig teststore.anmka.com
   ```

2. تأكد من Apache config:
   ```bash
   sudo apache2ctl configtest
   sudo systemctl reload apache2
   ```

3. تأكد من Next.js middleware:
   - تحقق من logs: `pm2 logs chatbot-frontend`
   - تأكد من أن الـ hostname يصل للـ middleware

### المشكلة: SSL لا يعمل على Subdomains
**الحل:**
- استخدم Wildcard Certificate
- أو استخدم Cloudflare (SSL تلقائي)

---

## 📊 Status Check Commands

```bash
# Check services
pm2 list
pm2 logs chatbot-frontend --lines 10
pm2 logs chatbot-backend --lines 10

# Check Apache
sudo systemctl status apache2
sudo apache2ctl configtest
sudo tail -f /var/log/apache2/error.log

# Check ports
netstat -tlnp | grep -E ":(3033|5050|8080)"

# Test subdomain routing
curl -H "Host: teststore.anmka.com" http://localhost:3033/
```

---

## ✅ النظام جاهز!

الآن أي subdomain جديد سيشتغل تلقائياً:
- `storename.anmka.com` → يعرض موقع المتجر
- `anotherstore.anmka.com` → يعرض موقع متجر آخر
- وهكذا...

**لا حاجة لأي إعدادات إضافية!** 🎉










