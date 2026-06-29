# SMS API Documentation - SMSMisr Integration
# توثيق SMS API - تكامل SMSMisr

**Provider**: SMSMisr  
**Base URL**: `https://smsmisr.com/api/SMS/`  
**OTP URL**: `https://smsmisr.com/api/OTP/`

---

## Overview | نظرة عامة

This document provides comprehensive documentation for the SMS service integration with SMSMisr API in the Anmka workflow system. It includes configuration, environment variables, API endpoints, request/response formats, and integration examples.

يوفر هذا المستند توثيقاً شاملاً لخدمة SMS المكاملة مع SMSMisr API في نظام workflow الخاص بـ Anmka. يتضمن الإعداد، متغيرات البيئة، نقاط النهاية للـ API، تنسيقات الطلبات والاستجابات، وأمثلة التكامل.

---

## Table of Contents | جدول المحتويات

1. [Environment Variables](#environment-variables)
2. [Configuration Setup](#configuration-setup)
3. [API Endpoints](#api-endpoints)
4. [Request/Response Formats](#requestresponse-formats)
5. [Response Codes](#response-codes)
6. [Phone Number Formatting](#phone-number-formatting)
7. [Integration Examples](#integration-examples)
8. [Error Handling](#error-handling)
9. [Rate Limiting](#rate-limiting)
10. [Testing](#testing)

---

## Environment Variables | متغيرات البيئة

The SMS service requires the following environment variables in your `.env` file:

تتطلب خدمة SMS المتغيرات البيئية التالية في ملف `.env` الخاص بك:

### Required Variables | المتغيرات المطلوبة

```env
# SMSMisr API Credentials
SMSMISR_USERNAME=your_username
SMSMISR_PASSWORD=your_password
SMSMISR_SENDER=Anmka
SMSMISR_OTP_SENDER=your_otp_sender_id
SMSMISR_ENV=2
```

### Variable Descriptions | وصف المتغيرات

| Variable | Type | Required | Default | Description |
|----------|------|----------|---------|-------------|
| `SMSMISR_USERNAME` | string | Yes | - | SMSMisr account username |
| `SMSMISR_PASSWORD` | string | Yes | - | SMSMisr account password |
| `SMSMISR_SENDER` | string | Yes | `Anmka` | SMS sender name/ID for regular SMS |
| `SMSMISR_OTP_SENDER` | string | No | - | OTP sender ID (if different from regular sender) |
| `SMSMISR_ENV` | string | No | `2` | Environment: `1` = production, `2` = test |

### Example .env Configuration | مثال على إعداد .env

```env
# SMSMisr Configuration
SMSMISR_USERNAME=my_smsmisr_username
SMSMISR_PASSWORD=my_smsmisr_password
SMSMISR_SENDER=Anmka
SMSMISR_OTP_SENDER=b611afb996655a94c8e942a823f1421de42bf8335d24ba1f84c437b2ab11ca27
SMSMISR_ENV=1
```

**Note**: 
- Set `SMSMISR_ENV=1` for production
- Set `SMSMISR_ENV=2` for testing
- The sender name must be approved by SMSMisr
- OTP sender ID is typically a hash provided by SMSMisr

---

## Configuration Setup | إعداد التكوين

### Step 1: Get SMSMisr Account | الحصول على حساب SMSMisr

1. Visit [SMSMisr](https://smsmisr.com/)
2. Create an account
3. Get your username and password
4. Request sender ID approval
5. Get OTP sender ID (if using OTP API)

### Step 2: Configure Environment Variables | إعداد متغيرات البيئة

1. Open your `.env` file in the backend directory
2. Add the SMSMisr credentials:

```env
SMSMISR_USERNAME=your_username_here
SMSMISR_PASSWORD=your_password_here
SMSMISR_SENDER=Anmka
SMSMISR_OTP_SENDER=your_otp_sender_id
SMSMISR_ENV=1
```

### Step 3: Verify Configuration | التحقق من التكوين

The service will log initialization details when the server starts:

```javascript
SMS Service initialized {
  hasUsername: true,
  hasPassword: true,
  hasSender: true,
  environment: '1',
  maxRetries: 3
}
```

---

## API Endpoints | نقاط النهاية للـ API

### 1. SMS API Endpoint | نقطة النهاية لـ SMS API

**URL**: `https://smsmisr.com/api/SMS/`  
**Method**: `POST`  
**Content-Type**: `application/json` or `application/x-www-form-urlencoded`

#### Request Body | جسم الطلب

```json
{
  "environment": "1",
  "username": "your_username",
  "password": "your_password",
  "language": "2",
  "sender": "Anmka",
  "mobile": "201234567890",
  "message": "Your message text here"
}
```

#### Request Parameters | معاملات الطلب

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `environment` | string | Yes | `1` = production, `2` = test |
| `username` | string | Yes | SMSMisr username |
| `password` | string | Yes | SMSMisr password |
| `language` | string | Yes | `1` = English, `2` = Arabic, `3` = Unicode |
| `sender` | string | Yes | Approved sender name/ID |
| `mobile` | string | Yes | Phone number (12 digits for Egypt: 20XXXXXXXXXX) |
| `message` | string | Yes | Message text (max 160 characters for single SMS) |

### 2. OTP API Endpoint | نقطة النهاية لـ OTP API

**URL**: `https://smsmisr.com/api/OTP/`  
**Method**: `POST`  
**Content-Type**: `application/json`

#### Request Body | جسم الطلب

```json
{
  "environment": "1",
  "username": "your_username",
  "password": "your_password",
  "sender": "your_otp_sender_id",
  "mobile": "201234567890",
  "template": "template_token",
  "otp": "123456"
}
```

#### Request Parameters | معاملات الطلب

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `environment` | string | Yes | `1` = production, `2` = test |
| `username` | string | Yes | SMSMisr username |
| `password` | string | Yes | SMSMisr password |
| `sender` | string | Yes | OTP sender ID (hash) |
| `mobile` | string | Yes | Phone number |
| `template` | string | Yes | OTP template token |
| `otp` | string | Yes | OTP code (usually 6 digits) |

---

## Request/Response Formats | تنسيقات الطلب والاستجابة

### Regular SMS Request | طلب SMS العادي

#### Example Request (JSON) | مثال على الطلب (JSON)

```javascript
const requestData = {
  environment: "1",
  username: "my_username",
  password: "my_password",
  language: "2", // Arabic
  sender: "Anmka",
  mobile: "201234567890",
  message: "مرحباً! هذه رسالة تجريبية من أنمكا."
};

// POST request
const response = await axios.post('https://smsmisr.com/api/SMS/', requestData, {
  headers: { 'Content-Type': 'application/json' },
  timeout: 30000
});
```

#### Example Request (Form URL Encoded) | مثال على الطلب (Form URL Encoded)

```javascript
const params = new URLSearchParams({
  environment: "1",
  username: "my_username",
  password: "my_password",
  language: "2",
  sender: "Anmka",
  mobile: "201234567890",
  message: "مرحباً! هذه رسالة تجريبية من أنمكا."
});

const response = await axios.post(
  'https://smsmisr.com/api/SMS/',
  params.toString(),
  {
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    timeout: 30000
  }
);
```

### Success Response | استجابة النجاح

```json
{
  "code": 1901,
  "message": "Success",
  "SMSID": "123456789"
}
```

### Error Response | استجابة الخطأ

```json
{
  "code": 1902,
  "message": "Invalid username or password"
}
```

---

## Response Codes | أكواد الاستجابة

### SMS API Response Codes | أكواد استجابة SMS API

| Code | Description | Meaning |
|------|-------------|---------|
| `1901` | Success | الرسالة أُرسلت بنجاح |
| `1902` | Invalid username or password | اسم المستخدم أو كلمة المرور غير صحيحة |
| `1903` | Insufficient credit | رصيد غير كافي |
| `1904` | Invalid sender | اسم المرسل غير صحيح أو غير معتمد |
| `1905` | Invalid mobile number | رقم الهاتف غير صحيح |
| `1906` | Service temporarily unavailable | الخدمة غير متاحة مؤقتاً (يمكن إعادة المحاولة) |
| `1907` | Invalid message text | نص الرسالة غير صحيح |
| `1908` | Invalid language | كود اللغة غير صحيح |
| `1909` | Connection error | خطأ في الاتصال (يمكن إعادة المحاولة) |

### OTP API Response Codes | أكواد استجابة OTP API

| Code | Description | Meaning |
|------|-------------|---------|
| `4901` | Success | OTP أُرسل بنجاح |
| `4903` | Invalid username/password | اسم المستخدم أو كلمة المرور غير صحيحة |
| `4904` | Invalid sender | معرف المرسل غير صحيح |
| `4905` | Invalid mobile | رقم الهاتف غير صحيح |
| `4906` | Insufficient Credit | رصيد غير كافي |
| `4907` | Server updating | الخادم قيد التحديث (يمكن إعادة المحاولة) |
| `4908` | Invalid OTP | كود OTP غير صحيح |
| `4909` | Invalid Template Token | رمز القالب غير صحيح |
| `4912` | Invalid Environment | البيئة غير صحيحة (يجب أن تكون 1 أو 2) |

---

## Phone Number Formatting | تنسيق أرقام الهواتف

The SMS service automatically formats phone numbers. Here's how it works:

تقوم خدمة SMS بتنسيق أرقام الهواتف تلقائياً. إليك كيفية عملها:

### Egyptian Phone Numbers | الأرقام المصرية

| Input Format | Output Format | Description |
|--------------|---------------|-------------|
| `01234567890` | `201234567890` | Local format (starts with 0) |
| `1234567890` | `201234567890` | 10 digits without country code |
| `0201234567890` | `201234567890` | Country code with leading 0 |
| `201234567890` | `201234567890` | Already formatted correctly |

### International Phone Numbers | الأرقام الدولية

- Must be 10-15 digits
- Must include country code
- Example: `971501234567` (UAE)

### Formatting Rules | قواعد التنسيق

1. **Remove all non-digit characters** (spaces, dashes, parentheses, etc.)
2. **Egyptian numbers**:
   - If starts with `020`, remove leading `0` → `20XXXXXXXXXX`
   - If starts with `0`, replace with `20` → `20XXXXXXXXXX`
   - If 10 digits without country code, add `20` → `20XXXXXXXXXX`
   - Final format must be exactly 12 digits starting with `20`
3. **International numbers**:
   - Must be 10-15 digits
   - Must include country code
   - No leading zeros

### Example Code | مثال على الكود

```javascript
// Input examples
formatPhoneNumber('01234567890')    // → '201234567890'
formatPhoneNumber('+201234567890')  // → '201234567890'
formatPhoneNumber('20 123 456 7890') // → '201234567890'
formatPhoneNumber('1234567890')     // → '201234567890'
```

---

## Integration Examples | أمثلة التكامل

### 1. Using the SMS Service in Code | استخدام خدمة SMS في الكود

```javascript
import { smsService } from './services/sms.service.js';

// Send a regular SMS
const result = await smsService.sendSms({
  phone: '01234567890',
  message: 'مرحباً! هذه رسالة من أنمكا.',
  language: 'ar',
  companyId: 'company-uuid',
  type: 'general'
});

if (result.success) {
  console.log('SMS sent successfully!');
  console.log('SMS ID:', result.smsId);
} else {
  console.error('Failed to send SMS:', result.message);
  console.error('Error code:', result.code);
}
```

### 2. Send OTP SMS | إرسال OTP عبر SMS

```javascript
import { smsService } from './services/sms.service.js';

// Send OTP
const result = await smsService.sendOtpSms(
  '01234567890',
  '123456',
  'company-uuid'
);

if (result.success) {
  console.log('OTP sent successfully!');
} else {
  if (result.rateLimited) {
    console.error('Rate limited. Please wait.');
  } else {
    console.error('Failed to send OTP:', result.message);
  }
}
```

### 3. Send Bulk SMS | إرسال SMS جماعي

```javascript
import { smsService } from './services/sms.service.js';

const phones = [
  '01234567890',
  '01987654321',
  '01555123456'
];

const results = await smsService.sendBulkSms({
  phones: phones,
  message: 'مرحباً! هذه رسالة جماعية من أنمكا.',
  language: 'ar',
  companyId: 'company-uuid',
  type: 'bulk'
});

results.forEach(result => {
  if (result.success) {
    console.log(`SMS sent to batch:`, result.phones);
  } else {
    console.error(`Failed batch:`, result.error);
  }
});
```

### 4. Predefined SMS Messages | رسائل SMS محددة مسبقاً

```javascript
import { smsService } from './services/sms.service.js';

// Welcome SMS
await smsService.sendWelcomeSms('01234567890', 'أحمد', 'company-uuid');

// Trial ending SMS
await smsService.sendTrialEndingSms('01234567890', 'أحمد', 3, 'company-uuid');

// Trial ended SMS
await smsService.sendTrialEndedSms('01234567890', 'أحمد', 'company-uuid');

// Subscription expiring SMS
await smsService.sendSubscriptionExpiringSms('01234567890', 'أحمد', 7, 'company-uuid');

// Subscription expired SMS
await smsService.sendSubscriptionExpiredSms('01234567890', 'أحمد', 'company-uuid');

// Payment success SMS
await smsService.sendPaymentSuccessSms('01234567890', 'أحمد', 'PRO', 'company-uuid');

// Subscription activated SMS
await smsService.sendSubscriptionActivatedSms('01234567890', 'أحمد', 'PRO', 'company-uuid');

// Message limit warning SMS
await smsService.sendMessageLimitWarningSms('01234567890', 'أحمد', 50, 'company-uuid');
```

### 5. Direct API Call (cURL) | استدعاء API مباشر (cURL)

```bash
# Send regular SMS
curl -X POST "https://smsmisr.com/api/SMS/" \
  -H "Content-Type: application/json" \
  -d '{
    "environment": "1",
    "username": "your_username",
    "password": "your_password",
    "language": "2",
    "sender": "Anmka",
    "mobile": "201234567890",
    "message": "مرحباً! هذه رسالة تجريبية."
  }'
```

### 6. PHP Integration | تكامل PHP

```php
<?php

function sendSMS($phone, $message) {
    $url = "https://smsmisr.com/api/SMS/";
    
    $data = [
        'environment' => '1',
        'username' => getenv('SMSMISR_USERNAME'),
        'password' => getenv('SMSMISR_PASSWORD'),
        'language' => '2',
        'sender' => getenv('SMSMISR_SENDER'),
        'mobile' => $phone,
        'message' => $message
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
        if ($result['code'] == 1901) {
            return ['success' => true, 'smsId' => $result['SMSID']];
        }
    }
    
    return ['success' => false, 'error' => $response];
}

// Usage
$result = sendSMS('201234567890', 'مرحباً! هذه رسالة تجريبية.');
if ($result['success']) {
    echo "SMS sent successfully!";
} else {
    echo "Failed: " . $result['error'];
}
?>
```

### 7. Python Integration | تكامل Python

```python
import requests
import os
import json

def send_sms(phone, message):
    url = "https://smsmisr.com/api/SMS/"
    
    data = {
        'environment': '1',
        'username': os.getenv('SMSMISR_USERNAME'),
        'password': os.getenv('SMSMISR_PASSWORD'),
        'language': '2',
        'sender': os.getenv('SMSMISR_SENDER'),
        'mobile': phone,
        'message': message
    }
    
    headers = {
        'Content-Type': 'application/json'
    }
    
    try:
        response = requests.post(url, json=data, headers=headers, timeout=30)
        response.raise_for_status()
        
        result = response.json()
        if result.get('code') == 1901:
            return {'success': True, 'smsId': result.get('SMSID')}
        else:
            return {'success': False, 'error': result}
    except requests.exceptions.RequestException as e:
        return {'success': False, 'error': str(e)}

# Usage
result = send_sms('201234567890', 'مرحباً! هذه رسالة تجريبية.')
if result['success']:
    print("SMS sent successfully!")
else:
    print(f"Failed: {result['error']}")
```

---

## Error Handling | معالجة الأخطاء

### Automatic Retry Logic | منطق إعادة المحاولة التلقائي

The SMS service includes automatic retry logic for certain error conditions:

تشمل خدمة SMS منطق إعادة المحاولة التلقائي لبعض حالات الخطأ:

#### Retryable Errors | الأخطاء القابلة لإعادة المحاولة

- **Code 1906**: Service temporarily unavailable
- **Code 1909**: Connection error
- **Code 4907**: Server updating (OTP API)
- Network timeouts
- Connection refused errors

#### Retry Configuration | إعدادات إعادة المحاولة

```javascript
maxRetries: 3
retryDelays: [1000, 3000, 5000] // 1s, 3s, 5s
```

The service will automatically retry up to 3 times with increasing delays.

ستقوم الخدمة بإعادة المحاولة تلقائياً حتى 3 مرات مع تأخيرات متزايدة.

### Error Response Structure | هيكل استجابة الخطأ

```javascript
{
  success: false,
  code: '1902',
  message: 'Invalid username or password'
}
```

### Handling Errors in Code | معالجة الأخطاء في الكود

```javascript
try {
  const result = await smsService.sendSms({
    phone: '01234567890',
    message: 'Test message',
    language: 'ar'
  });
  
  if (result.success) {
    console.log('SMS sent:', result.smsId);
  } else {
    // Handle specific error codes
    switch (result.code) {
      case '1902':
        console.error('Invalid credentials');
        break;
      case '1903':
        console.error('Insufficient credit');
        break;
      case '1904':
        console.error('Invalid sender');
        break;
      case '1905':
        console.error('Invalid phone number');
        break;
      default:
        console.error('Error:', result.message);
    }
  }
} catch (error) {
  console.error('Exception:', error.message);
}
```

---

## Rate Limiting | الحد من المعدل

### OTP Rate Limiting | الحد من معدل OTP

The service implements rate limiting for OTP messages to prevent abuse:

تنفذ الخدمة حداً لمعدل رسائل OTP لمنع إساءة الاستخدام:

- **Limit**: 1 OTP per phone number every 2 minutes
- **Default window**: 2 minutes
- **Behavior**: If rate limited, returns `rateLimited: true` instead of sending

#### Example | مثال

```javascript
const result = await smsService.sendOtpSms('01234567890', '123456');

if (result.rateLimited) {
  console.log('Rate limited. Please wait 2 minutes.');
} else if (result.success) {
  console.log('OTP sent successfully');
} else {
  console.error('Error:', result.message);
}
```

### Checking Rate Limit Status | التحقق من حالة الحد من المعدل

```javascript
const isLimited = await smsService.isRateLimited('01234567890', 'otp', 2);

if (isLimited) {
  console.log('Rate limited - cannot send SMS');
} else {
  // Proceed with sending SMS
}
```

---

## SMS Logging | تسجيل SMS

All SMS messages are logged to the database (`smsLog` table) with the following information:

يتم تسجيل جميع رسائل SMS في قاعدة البيانات (جدول `smsLog`) بالمعلومات التالية:

- Phone number
- Message content
- Type (general, otp, welcome, etc.)
- Status (sent, failed, error)
- Response from API
- Retry count
- Error message (if any)
- Timestamp

---

## Testing | الاختبار

### 1. Test Environment | بيئة الاختبار

Set `SMSMISR_ENV=2` in your `.env` file for testing:

```env
SMSMISR_ENV=2
```

### 2. Test Phone Number | رقم هاتف للاختبار

Use a valid test phone number (your own number for testing):

```javascript
const testResult = await smsService.sendSms({
  phone: '01234567890', // Your test number
  message: 'Test message from Anmka',
  language: 'ar',
  type: 'test'
});

console.log('Test result:', testResult);
```

### 3. Check SMS Balance | التحقق من رصيد SMS

```javascript
const balance = await smsService.checkBalance();
console.log('SMS Balance:', balance);
```

### 4. Verify Configuration | التحقق من التكوين

Check server logs when the service initializes:

```
SMS Service initialized {
  hasUsername: true,
  hasPassword: true,
  hasSender: true,
  environment: '1',
  maxRetries: 3
}
```

---

## Best Practices | أفضل الممارسات

### 1. Message Length | طول الرسالة

- Keep messages concise (under 160 characters for single SMS)
- Arabic messages may use Unicode encoding (language code: 3)
- Longer messages will be split into multiple SMS (costs more)

### 2. Error Handling | معالجة الأخطاء

- Always check `result.success` before assuming SMS was sent
- Handle specific error codes appropriately
- Log errors for monitoring and debugging

### 3. Rate Limiting | الحد من المعدل

- Respect rate limits for OTP messages
- Implement client-side throttling for bulk messages
- Monitor SMS usage to prevent abuse

### 4. Security | الأمان

- **Never commit `.env` file to version control**
- Store credentials securely
- Use environment variables for all sensitive data
- Rotate credentials periodically

### 5. Cost Management | إدارة التكاليف

- Monitor SMS balance regularly
- Use short messages when possible
- Implement rate limiting to prevent abuse
- Track SMS usage per company/user

---

## Troubleshooting | حل المشاكل

### Common Issues | المشاكل الشائعة

#### 1. "Invalid username or password" (Code 1902)

**Solution**: 
- Verify `SMSMISR_USERNAME` and `SMSMISR_PASSWORD` in `.env`
- Check for extra spaces or special characters
- Ensure credentials are correct

#### 2. "Invalid sender" (Code 1904)

**Solution**:
- Verify sender name is approved by SMSMisr
- Check `SMSMISR_SENDER` value matches approved sender
- Contact SMSMisr support if sender not approved

#### 3. "Insufficient credit" (Code 1903)

**Solution**:
- Check SMS balance in SMSMisr dashboard
- Recharge your SMSMisr account
- Monitor usage to prevent running out

#### 4. "Invalid mobile number" (Code 1905)

**Solution**:
- Verify phone number format
- Ensure number includes country code
- Check phone number formatting function

#### 5. SMS not received | عدم استلام SMS

**Possible causes**:
- Phone number incorrect
- Message filtered by mobile carrier
- SMSMisr service issues
- Phone switched off or out of coverage

**Solution**:
- Verify phone number is correct
- Check SMS logs in database
- Contact SMSMisr support if issue persists
- Try sending to different number

---

## Support & Resources | الدعم والموارد

### SMSMisr Official Documentation
- Website: https://smsmisr.com/
- Support: Contact SMSMisr support team

### Internal Documentation
- Service file: `backend/src/services/sms.service.js`
- OTP service: `backend/src/services/otp.service.js`

### Contact
For issues related to SMS integration in Anmka system, contact the development team.

---

## Version | الإصدار

**Version**: 1.0.0  
**Last Updated**: 2024-06-30  
**Provider**: SMSMisr  
**Integration**: Anmka Workflow System

---

## Changelog | سجل التغييرات

### Version 1.0.0 (2024-06-30)
- Initial documentation
- SMS API integration
- OTP API integration
- Automatic retry logic
- Rate limiting
- Phone number formatting
- Comprehensive error handling

