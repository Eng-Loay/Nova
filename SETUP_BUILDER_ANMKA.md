# SaaS Chatbot على builder.anmka.com

## الروابط
- **الواجهة:** https://builder.anmka.com/saas-chatbot
- **API:** https://builder.anmka.com/saas-chatbot-api
- **تسجيل الدخول (أدمن):** admin@builder.anmka.com / Admin@123456

## البورتات (غير مستخدمة من قبل مشاريع أخرى)
| الخدمة   | البورت |
|----------|--------|
| Backend  | 5051   |
| Frontend | 3080   |

## قاعدة البيانات
- **اسم القاعدة:** `adminanmkavps_builderbot`
- **المستخدم:** `adminanmkavps_builderbot`
- **كلمة المرور:** `BuilderBot2024Secure` (يمكن تغييرها من `backend/.env` ثم من Hestia/MySQL)

## إعدادات Nginx
- الملف المضاف: `/home/adminanmkavps/conf/web/builder.anmka.com/nginx.ssl.conf_saas`
- المسارات:
  - `/saas-chatbot-api/` → Backend (5051)
  - `/saas-chatbot` و `/saas-chatbot/` → Frontend (3080)
- تم إضافة `builder` إلى قائمة الاستثناء في `block-anmka-subdomains.conf` حتى لا يُحظر الدومين.

## تشغيل/إيقاف الخدمات (PM2)
```bash
cd /home/adminanmkavps/web/builder.anmka.com/public_html/saas-chatbot

# تشغيل
pm2 start ecosystem.config.cjs

# إيقاف
pm2 stop builder-chatbot-api builder-chatbot-web

# إعادة تشغيل
pm2 restart builder-chatbot-api builder-chatbot-web

# عرض الحالة
pm2 list
pm2 logs builder-chatbot-api
pm2 logs builder-chatbot-web
```

## الملفات المُعدّلة
- `backend/.env` — PORT=5051، FRONTEND_URL، DATABASE_URL، BACKEND_URL، دومين builder
- `frontend/.env` — PORT=3080، NEXT_PUBLIC_API_URL، NEXT_PUBLIC_SITE_URL
- `frontend/next.config.js` — basePath و assetPrefix = `/saas-chatbot`
- `backend/src/server.js` — CORS يتضمن builder.anmka.com

## إعادة تحميل Nginx بعد تعديل الإعدادات
```bash
nginx -t && systemctl reload nginx
```
