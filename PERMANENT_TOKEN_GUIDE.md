# كيفية الحصول على توكن صالح مدى الحياة
# How to Generate Permanent (Lifetime) Access Token

**⚠️ تحذير: التوكن الدائم غير آمن - استخدمه فقط للتكامل بين الأنظمة**

**⚠️ Warning: Permanent tokens are less secure - use only for system integrations**

---

## نظرة عامة | Overview

يمكنك إنشاء JWT token صالح مدى الحياة (لا ينتهي أبداً) للتكامل بين الأنظمة. هذا التوكن مناسب للاستخدام في الأنظمة الخارجية التي تحتاج للوصول الدائم للـ API.

You can generate a JWT token that never expires for system integrations. This token is suitable for external systems that need permanent API access.

---

## طريقة 1: استخدام السكريبت (موصى به) | Method 1: Using Script (Recommended)

### الخطوات | Steps

1. **افتح Terminal/Command Prompt**

2. **انتقل إلى مجلد backend**:
   ```bash
   cd saas-chatbot/backend
   ```

3. **شغّل السكريبت**:
   ```bash
   node scripts/generate-permanent-token.js admin@workflow.anmka.com
   ```

   استبدل `admin@workflow.anmka.com` بالبريد الإلكتروني للمستخدم الذي تريد إنشاء التوكن له.

   Replace `admin@workflow.anmka.com` with the email of the user you want to generate the token for.

### مثال على الاستخدام | Usage Example

```bash
cd /home/adminanmkavps/web/workflow.anmka.com/public_html/saas-chatbot/backend
node scripts/generate-permanent-token.js admin@workflow.anmka.com
```

### المخرجات | Output

```
✅ Permanent Token Generated Successfully!
✅ تم إنشاء التوكن الدائم بنجاح!

================================================================================

📧 User Email: admin@workflow.anmka.com
👤 User Name: Admin User
🔑 User Role: SUPER_ADMIN
🏢 Company: Anmka

🔐 PERMANENT ACCESS TOKEN (Copy this token):
--------------------------------------------------------------------------------
eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOiJ1dWlkIiwidHlwZSI6ImFjY2VzcyIsInBlcm1hbmVudCI6dHJ1ZX0.example_signature
--------------------------------------------------------------------------------

⚠️  IMPORTANT NOTES / ملاحظات مهمة:
1. This token NEVER expires - use with caution
   هذا التوكن لا ينتهي أبداً - استخدمه بحذر

2. Store this token securely - never commit it to version control
   قم بتخزين هذا التوكن بشكل آمن - لا ترفعه إلى نظام التحكم في الإصدارات

3. To use this token in API requests:
   لاستخدام هذا التوكن في طلبات API:
   Authorization: Bearer <token>

4. Example cURL request:
   curl -X GET "https://workflow.anmka.com/api/v1/admin/leads" \
     -H "Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..." \
     -H "Content-Type: application/json"

================================================================================
```

---

## طريقة 2: إنشاء التوكن يدوياً (Node.js) | Method 2: Manual Generation (Node.js)

إذا كنت تريد إنشاء التوكن يدوياً، يمكنك استخدام الكود التالي:

If you want to generate the token manually, you can use the following code:

### إنشاء ملف `generate-token.js`:

```javascript
const jwt = require('jsonwebtoken');
require('dotenv').config();

// User ID (UUID) - يجب الحصول عليه من قاعدة البيانات
const userId = 'USER_UUID_HERE'; // Replace with actual user ID
const JWT_SECRET = process.env.JWT_SECRET;

// Generate token WITHOUT expiration
const token = jwt.sign(
  { 
    userId: userId, 
    type: 'access',
    permanent: true 
  },
  JWT_SECRET
  // No expiresIn = token never expires
);

console.log('Permanent Token:', token);
```

### تشغيل الملف:

```bash
node generate-token.js
```

---

## طريقة 3: استخدام API (يتطلب endpoint خاص) | Method 3: Using API (Requires Special Endpoint)

**ملاحظة**: هذه الطريقة تتطلب إضافة endpoint خاص في النظام.

**Note**: This method requires adding a special endpoint to the system.

---

## استخدام التوكن | Using the Token

بعد الحصول على التوكن الدائم، استخدمه في Header للطلبات:

After obtaining the permanent token, use it in the Authorization header:

```http
Authorization: Bearer <permanent_token>
```

### مثال cURL | cURL Example

```bash
curl -X GET "https://workflow.anmka.com/api/v1/admin/leads" \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..." \
  -H "Content-Type: application/json"
```

### مثال JavaScript | JavaScript Example

```javascript
const axios = require('axios');

const PERMANENT_TOKEN = 'your_permanent_token_here';

async function getLeads() {
  try {
    const response = await axios.get('https://workflow.anmka.com/api/v1/admin/leads', {
      headers: {
        'Authorization': `Bearer ${PERMANENT_TOKEN}`,
        'Content-Type': 'application/json'
      }
    });
    
    console.log('Leads:', response.data);
    return response.data;
  } catch (error) {
    console.error('Error:', error.response?.data || error.message);
    throw error;
  }
}

getLeads();
```

### مثال PHP | PHP Example

```php
<?php

$permanentToken = 'your_permanent_token_here';

$ch = curl_init('https://workflow.anmka.com/api/v1/admin/leads');
curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
curl_setopt($ch, CURLOPT_HTTPHEADER, [
    "Authorization: Bearer {$permanentToken}",
    "Content-Type: application/json"
]);

$response = curl_exec($ch);
$httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
curl_close($ch);

if ($httpCode === 200) {
    $data = json_decode($response, true);
    print_r($data);
} else {
    echo "Error: HTTP {$httpCode}\n";
}
?>
```

### مثال Python | Python Example

```python
import requests

PERMANENT_TOKEN = 'your_permanent_token_here'

def get_leads():
    url = 'https://workflow.anmka.com/api/v1/admin/leads'
    headers = {
        'Authorization': f'Bearer {PERMANENT_TOKEN}',
        'Content-Type': 'application/json'
    }
    
    response = requests.get(url, headers=headers)
    response.raise_for_status()
    
    return response.json()

# Usage
try:
    leads = get_leads()
    print(leads)
except requests.exceptions.RequestException as e:
    print(f"Error: {e}")
```

---

## ⚠️ تحذيرات الأمان | Security Warnings

### 1. **التوكن الدائم غير آمن** | Permanent Tokens Are Less Secure

- التوكن الدائم لا ينتهي أبداً
- إذا تم اختراق التوكن، يمكن استخدامه للأبد حتى تقوم بإلغائه
- استخدمه فقط للتكامل بين الأنظمة الداخلية الموثوقة

- Permanent tokens never expire
- If the token is compromised, it can be used forever until you revoke it
- Use only for trusted internal system integrations

### 2. **التخزين الآمن** | Secure Storage

- **لا ترفع التوكن إلى Git/GitHub أو أي نظام تحكم في الإصدارات**
- **لا تشارك التوكن عبر البريد الإلكتروني أو الرسائل النصية غير المشفرة**
- استخدم متغيرات البيئة (Environment Variables) لتخزين التوكن
- استخدم خدمات إدارة الأسرار (Secret Management) في بيئة الإنتاج

- **Never commit the token to Git/GitHub or any version control system**
- **Never share the token via email or unencrypted messages**
- Use environment variables to store the token
- Use secret management services in production

### 3. **إدارة التوكنات** | Token Management

- احتفظ بسجل للتوكنات التي قمت بإنشائها
- إذا شككت في أن التوكن تم اختراقه، قم بإنشاء توكن جديد
- راجع التوكنات المنتظمة وحذف التوكنات غير المستخدمة

- Keep a record of tokens you've created
- If you suspect a token has been compromised, generate a new one
- Review tokens regularly and delete unused tokens

---

## كيفية إلغاء التوكن | How to Revoke Token

للأسف، JWT tokens لا يمكن إلغاؤها مباشرة لأنها لا تحتاج للتحقق من قاعدة البيانات. 

Unfortunately, JWT tokens cannot be directly revoked because they don't require database verification.

**الخيارات المتاحة | Available Options:**

1. **تغيير JWT_SECRET**: سيؤدي ذلك إلى إلغاء جميع التوكنات (ليس موصى به)
   - Change JWT_SECRET: This will revoke all tokens (not recommended)

2. **إنشاء توكن جديد**: استخدم توكن جديد وأزل التوكن القديم
   - Generate a new token: Use a new token and remove the old one

3. **إضافة نظام API Keys**: نظام أفضل لإدارة التوكنات الدائمة (يتطلب تطوير)
   - Add API Keys system: Better system for managing permanent tokens (requires development)

---

## مقارنة التوكنات | Token Comparison

| الميزة | Access Token (عادي) | Permanent Token |
|--------|---------------------|-----------------|
| **الصلاحية** | 24 ساعة | إلى الأبد |
| **الأمان** | أكثر أماناً | أقل أماناً |
| **الاستخدام** | للاستخدام اليومي | للتكامل بين الأنظمة |
| **الإلغاء** | ينتهي تلقائياً | لا يمكن إلغاؤه مباشرة |

| Feature | Access Token (Normal) | Permanent Token |
|---------|----------------------|-----------------|
| **Expiration** | 24 hours | Forever |
| **Security** | More secure | Less secure |
| **Usage** | Daily use | System integrations |
| **Revocation** | Expires automatically | Cannot be directly revoked |

---

## الدعم | Support

للمساعدة أو الأسئلة، يرجى الاتصال بفريق تطوير Anmka.

For help or questions, please contact the Anmka development team.

---

## الإصدار | Version

**Version**: 1.0.0  
**Last Updated**: 2024-06-30

