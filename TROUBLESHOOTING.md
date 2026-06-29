# 🔧 حل مشاكل Subdomain

## المشكلة: Subdomain بيظهر صفحة "Success!" بدل الموقع

### ✅ الحلول السريعة:

#### 1. امسح Cache المتصفح (الأهم!)
```
Chrome/Edge:
- اضغط Ctrl+Shift+Delete (Windows) أو Cmd+Shift+Delete (Mac)
- اختر "Cached images and files"
- اضغط "Clear data"

أو:
- اضغط Ctrl+F5 (Hard Refresh)
- أو افتح في Incognito/Private Mode
```

#### 2. تأكد من DNS
```bash
# من Terminal
dig demo122.anmka.com

# يجب أن يظهر IP السيرفر: 77.237.232.181
```

**إذا كان IP مختلف:**
- انتظر 5-10 دقائق (DNS propagation)
- أو امسح DNS cache:
  ```bash
  # Windows
  ipconfig /flushdns
  
  # Mac
  sudo dscacheutil -flushcache
  
  # Linux
  sudo systemd-resolve --flush-caches
  ```

#### 3. تأكد من Port
```
إذا كنت تستخدم port 8080:
http://demo122.anmka.com:8080

إذا كان Apache على port 80:
http://demo122.anmka.com
```

---

## ✅ التحقق من أن كل شيء يعمل:

### من السيرفر:
```bash
# Test Apache routing
curl -H "Host: demo122.anmka.com" http://localhost:8080/ | grep "catalog"

# Test Next.js
curl -H "Host: demo122.anmka.com" http://localhost:3033/ | grep "catalog"

# Test API
curl http://localhost:5050/api/v1/website/public/demo122
```

### من المتصفح:
1. افتح `http://demo122.anmka.com:8080` في Incognito Mode
2. يجب أن يظهر الموقع وليس صفحة "Success!"

---

## 🐛 إذا لسه المشكلة موجودة:

### 1. تأكد من Apache Config
```bash
sudo apache2ctl configtest
sudo systemctl status apache2
```

### 2. تأكد من Next.js
```bash
pm2 logs chatbot-frontend --lines 20
```

### 3. تأكد من الـ Company موجودة
```bash
cd /home/adminanmkavps/web/workflow.anmka.com/public_html/saas-chatbot/backend
node -e "const { PrismaClient } = require('@prisma/client'); const prisma = new PrismaClient(); prisma.company.findFirst({ where: { slug: 'demo122' } }).then(c => console.log(c ? '✅ Found' : '❌ Not found')).finally(() => prisma.\$disconnect());"
```

---

## 📝 ملاحظات مهمة:

1. **Cache المتصفح:** المشكلة الأكثر شيوعاً!
2. **DNS Propagation:** يحتاج وقت (5-10 دقائق)
3. **Port Number:** تأكد إنك بتستخدم Port صح (8080 أو 80)
4. **Incognito Mode:** استخدمه للاختبار (بدون cache)

---

## ✅ النظام جاهز!

الـ routing شغال صح من السيرفر. المشكلة على الأرجح من:
- Cache المتصفح ← امسحه!
- DNS propagation ← انتظر قليلاً
- Port number ← تأكد من الـ port










