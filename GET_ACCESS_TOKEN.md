# كيفية الحصول على Access Token
# How to Get Access Token

**Base URL**: `https://workflow.anmka.com/api/v1/auth`

---

## نظرة عامة | Overview

للوصول إلى APIs في نظام workflow.anmka.com، تحتاج إلى Access Token (توكن الوصول). يتم الحصول على التوكن من خلال عملية تسجيل الدخول (Login).

To access APIs in the workflow.anmka.com system, you need an Access Token. The token is obtained through the login process.

---

## طريقة الحصول على التوكن | How to Get Token

### 1. تسجيل الدخول | Login

**Endpoint**: `POST /api/v1/auth/login`

#### Request | الطلب

```http
POST https://workflow.anmka.com/api/v1/auth/login
Content-Type: application/json

{
  "identifier": "admin@workflow.anmka.com",
  "password": "your_password"
}
```

**Request Fields | حقول الطلب:**

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `identifier` | string | Yes | Email or phone number |
| `password` | string | Yes | Password |

**Note**: يمكن استخدام `email` بدلاً من `identifier` (للتوافق مع الإصدارات السابقة)

#### Response | الاستجابة

```json
{
  "success": true,
  "message": "Login successful",
  "messageAr": "تم تسجيل الدخول بنجاح",
  "data": {
    "user": {
      "id": "uuid",
      "email": "admin@workflow.anmka.com",
      "name": "Admin User",
      "role": "SUPER_ADMIN",
      "companyId": "uuid"
    },
    "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOiJ1dWlkIiwidHlwZSI6ImFjY2VzcyIsImlhdCI6MTcwNTMwMDAwMCwiZXhwIjoxNzA1Mzg2NDAwfQ.example_signature"
  }
}
```

**الـ `accessToken` هو التوكن الذي تحتاجه!**

The `accessToken` is the token you need!

---

## أمثلة | Examples

### cURL

```bash
curl -X POST "https://workflow.anmka.com/api/v1/auth/login" \
  -H "Content-Type: application/json" \
  -d '{
    "identifier": "admin@workflow.anmka.com",
    "password": "your_password"
  }'
```

### JavaScript/Node.js

```javascript
const axios = require('axios');

async function getAccessToken(email, password) {
  try {
    const response = await axios.post('https://workflow.anmka.com/api/v1/auth/login', {
      identifier: email,
      password: password
    }, {
      headers: {
        'Content-Type': 'application/json'
      }
    });

    const accessToken = response.data.data.accessToken;
    console.log('Access Token:', accessToken);
    return accessToken;
  } catch (error) {
    console.error('Login failed:', error.response?.data || error.message);
    throw error;
  }
}

// Usage
const token = await getAccessToken('admin@workflow.anmka.com', 'your_password');
console.log('Token:', token);
```

### PHP

```php
<?php

function getAccessToken($email, $password) {
    $url = "https://workflow.anmka.com/api/v1/auth/login";
    
    $data = [
        'identifier' => $email,
        'password' => $password
    ];
    
    $ch = curl_init($url);
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_POST, true);
    curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($data));
    curl_setopt($ch, CURLOPT_HTTPHEADER, [
        'Content-Type: application/json'
    ]);
    
    $response = curl_exec($ch);
    $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    
    if ($httpCode === 200) {
        $result = json_decode($response, true);
        return $result['data']['accessToken'];
    } else {
        throw new Exception("Login failed with status code: {$httpCode}");
    }
}

// Usage
try {
    $token = getAccessToken('admin@workflow.anmka.com', 'your_password');
    echo "Access Token: " . $token . "\n";
} catch (Exception $e) {
    echo "Error: " . $e->getMessage() . "\n";
}
?>
```

### Python

```python
import requests
import json

def get_access_token(email, password):
    url = "https://workflow.anmka.com/api/v1/auth/login"
    
    data = {
        "identifier": email,
        "password": password
    }
    
    headers = {
        "Content-Type": "application/json"
    }
    
    response = requests.post(url, json=data, headers=headers)
    response.raise_for_status()
    
    result = response.json()
    return result['data']['accessToken']

# Usage
try:
    token = get_access_token('admin@workflow.anmka.com', 'your_password')
    print(f"Access Token: {token}")
except requests.exceptions.RequestException as e:
    print(f"Error: {e}")
```

---

## استخدام التوكن | Using the Token

بعد الحصول على Access Token، استخدمه في Header للطلبات:

After obtaining the Access Token, use it in the Authorization header:

```http
Authorization: Bearer <access_token>
```

### مثال | Example

```bash
curl -X GET "https://workflow.anmka.com/api/v1/admin/leads" \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..." \
  -H "Content-Type: application/json"
```

---

## صلاحية التوكن | Token Expiration

- **Access Token** صالح لمدة **1 يوم (24 ساعة)**
- بعد انتهاء الصلاحية، تحتاج إلى تسجيل الدخول مرة أخرى للحصول على توكن جديد
- يمكنك استخدام Refresh Token لتجديد Access Token (انظر أدناه)

- **Access Token** is valid for **1 day (24 hours)**
- After expiration, you need to login again to get a new token
- You can use Refresh Token to renew Access Token (see below)

---

## تجديد التوكن | Refresh Token

إذا كان لديك Refresh Token، يمكنك تجديد Access Token دون الحاجة لتسجيل الدخول مرة أخرى:

If you have a Refresh Token, you can renew the Access Token without logging in again:

**Endpoint**: `POST /api/v1/auth/refresh`

```bash
curl -X POST "https://workflow.anmka.com/api/v1/auth/refresh" \
  -H "Content-Type: application/json" \
  -d '{
    "refreshToken": "your_refresh_token"
  }'
```

---

## الأخطاء الشائعة | Common Errors

### 401 Unauthorized - Invalid Credentials

```json
{
  "success": false,
  "error": {
    "message": "Invalid credentials",
    "code": "INVALID_CREDENTIALS"
  }
}
```

**الحل**: تأكد من صحة البريد الإلكتروني وكلمة المرور

**Solution**: Verify email and password are correct

### 401 Unauthorized - Invalid Token

```json
{
  "success": false,
  "error": {
    "message": "Invalid or expired token",
    "code": "INVALID_TOKEN"
  }
}
```

**الحل**: قم بتسجيل الدخول مرة أخرى للحصول على توكن جديد

**Solution**: Login again to get a new token

---

## ملاحظات مهمة | Important Notes

1. **الأمان**: لا تشارك Access Token مع أي شخص
2. **التخزين**: قم بتخزين التوكن بشكل آمن
3. **التجديد**: تجديد التوكن قبل انتهاء صلاحيته
4. **الحماية**: استخدم HTTPS دائماً

1. **Security**: Never share your Access Token with anyone
2. **Storage**: Store the token securely
3. **Renewal**: Renew the token before it expires
4. **Protection**: Always use HTTPS

---

## معلومات إضافية | Additional Information

- **Base URL**: `https://workflow.anmka.com/api/v1`
- **Authentication**: Bearer Token
- **Token Type**: JWT (JSON Web Token)
- **Expiration**: 24 hours

---

## الدعم | Support

للمساعدة أو الأسئلة، يرجى الاتصال بفريق تطوير Anmka.

For help or questions, please contact the Anmka development team.

