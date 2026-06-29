# إعداد Apache لـ WebSocket Support

## المشكلة
Socket.io يتصل بنجاح عبر polling لكن يفشل عند الترقية إلى WebSocket.

## الحل

### 1. تفعيل الوحدات المطلوبة في Apache:

```bash
sudo a2enmod proxy
sudo a2enmod proxy_http
sudo a2enmod proxy_wstunnel
sudo a2enmod rewrite
sudo a2enmod headers
sudo systemctl restart apache2
```

### 2. إضافة الإعدادات إلى VirtualHost

أضف محتوى ملف `apache-chatbot-api.conf` إلى إعدادات VirtualHost لـ `workflow.anmka.com`

أو أضف هذا الكود مباشرة:

```apache
<IfModule mod_proxy.c>
    ProxyRequests Off
    ProxyPreserveHost On
    
    # WebSocket support for Socket.io - MUST be before general ProxyPass
    <LocationMatch "^/chatbot-api/socket\.io/">
        ProxyPass ws://localhost:5050/chatbot-api/socket.io/
        ProxyPassReverse ws://localhost:5050/chatbot-api/socket.io/
        ProxyPassReverse http://localhost:5050/chatbot-api/socket.io/
        
        RewriteEngine on
        RewriteCond %{HTTP:Upgrade} websocket [NC]
        RewriteCond %{HTTP:Connection} upgrade [NC]
        RewriteRule ^/?(.*) "ws://localhost:5050/chatbot-api/socket.io/$1" [P,L]
    </LocationMatch>
    
    # General API proxy
    ProxyPass /chatbot-api http://localhost:5050/chatbot-api
    ProxyPassReverse /chatbot-api http://localhost:5050/chatbot-api
    
    # CORS headers
    <Location /chatbot-api>
        Header set Access-Control-Allow-Origin "*"
        Header set Access-Control-Allow-Methods "GET, POST, PUT, DELETE, PATCH, OPTIONS"
        Header set Access-Control-Allow-Headers "Content-Type, Authorization, X-Company-ID"
        Header set Access-Control-Allow-Credentials "true"
    </Location>
</IfModule>
```

### 3. إعادة تشغيل Apache:

```bash
sudo apache2ctl configtest  # للتحقق من صحة الإعدادات
sudo systemctl restart apache2
```

### 4. إعادة تشغيل Backend:

```bash
cd /home/adminanmkavps/web/workflow.anmka.com/public_html/saas-chatbot
pm2 restart chatbot-backend
```

### 5. اختبار الاتصال:

1. افتح المتصفح → Developer Tools → Network tab
2. ابحث عن "WS" (WebSocket)
3. تأكد من نجاح الاتصال وعدم وجود أخطاء

## ملاحظات:

- Backend يعمل على المنفذ 5050 (حسب ecosystem.config.cjs)
- Socket.io الآن يدعم المسار `/chatbot-api/socket.io/` تلقائياً في production
- يمكنك أيضاً تعيين `SOCKET_IO_PATH=/chatbot-api/socket.io/` في ملف `.env` للتحكم اليدوي


