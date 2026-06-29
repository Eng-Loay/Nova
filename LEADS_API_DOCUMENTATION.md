# Leads API Documentation
# توثيق API العملاء المحتملين (الليدز)

**Base URL**: `https://workflow.anmka.com/api/v1/admin`  
**Authentication**: Required (Bearer Token)  
**Authorization**: Super Admin Only

---

## Overview | نظرة عامة

This API provides endpoints to manage potential customers (leads) for the admin company `admin@workflow.anmka.com`. Leads are users who have registered but don't have active subscriptions (trial users).

يوفر هذا الـ API endpoints لإدارة العملاء المحتملين (الليدز) لشركة الإدارة `admin@workflow.anmka.com`. الليدز هم المستخدمون المسجلون الذين لا يملكون اشتراكات نشطة (مستخدمون تجريبيون).

---

## Table of Contents | جدول المحتويات

1. [Get Leads](#1-get-leads)
2. [Update Lead Status](#2-update-lead-status)
3. [Lead Statuses](#lead-statuses)
4. [Examples](#examples)
5. [Periodic Integration](#periodic-integration)

---

## 1. Get Leads | الحصول على الليدز

Get all potential customers (leads) with filtering and pagination support.

الحصول على جميع العملاء المحتملين (الليدز) مع دعم التصفية والترقيم.

### Endpoint

```
GET /api/v1/admin/leads
```

### Headers

```
Authorization: Bearer <access_token>
Content-Type: application/json
```

### Query Parameters

| Parameter | Type | Required | Default | Description |
|-----------|------|----------|---------|-------------|
| `page` | integer | No | 1 | Page number |
| `limit` | integer | No | 20 | Number of leads per page |
| `status` | string | No | all | Filter by status: `NEW`, `CONTACTED`, `QUALIFIED`, `CONVERTED`, `LOST`, or `all` |
| `search` | string | No | - | Search by name, email, phone, or company name |
| `sortBy` | string | No | `createdAt` | Sort field: `createdAt`, `name`, `email`, etc. |
| `sortOrder` | string | No | `desc` | Sort order: `asc` or `desc` |

### Example Request | مثال على الطلب

```bash
# Get all leads (first page)
curl -X GET "https://workflow.anmka.com/api/v1/admin/leads" \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN" \
  -H "Content-Type: application/json"

# Get leads with filters
curl -X GET "https://workflow.anmka.com/api/v1/admin/leads?page=1&limit=50&status=NEW&search=ahmed" \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN" \
  -H "Content-Type: application/json"
```

### Response Structure | هيكل الاستجابة

```json
{
  "success": true,
  "data": [
    {
      "id": "uuid",
      "userId": "uuid",
      "companyId": "uuid",
      "name": "أحمد محمد",
      "email": "ahmed@example.com",
      "phone": "+201234567890",
      "companyName": "شركة أحمد",
      "status": "NEW",
      "notes": null,
      "source": "signup",
      "convertedAt": null,
      "subscriptionId": null,
      "createdAt": "2024-01-15T10:30:00.000Z",
      "updatedAt": "2024-01-15T10:30:00.000Z",
      "company": {
        "id": "uuid",
        "name": "شركة أحمد",
        "plan": "TRIAL",
        "trialEndDate": "2024-01-31T23:59:59.000Z",
        "subscriptionEndDate": null
      }
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 150,
    "totalPages": 8
  }
}
```

### Response Fields | حقول الاستجابة

| Field | Type | Description |
|-------|------|-------------|
| `id` | string (UUID) | Lead ID |
| `userId` | string (UUID) | User ID |
| `companyId` | string (UUID) | Company ID |
| `name` | string | Lead name |
| `email` | string | Lead email |
| `phone` | string \| null | Lead phone number |
| `companyName` | string \| null | Company name |
| `status` | string | Lead status (see [Lead Statuses](#lead-statuses)) |
| `notes` | string \| null | Lead notes |
| `source` | string | Lead source (signup, referral, etc.) |
| `convertedAt` | string (ISO date) \| null | Conversion date (if converted) |
| `subscriptionId` | string (UUID) \| null | Associated subscription ID (if converted) |
| `createdAt` | string (ISO date) | Creation date |
| `updatedAt` | string (ISO date) | Last update date |
| `company` | object | Company information |

### Company Object | كائن الشركة

| Field | Type | Description |
|-------|------|-------------|
| `id` | string (UUID) | Company ID |
| `name` | string | Company name |
| `plan` | string | Current plan (TRIAL, BASIC, PRO, ENTERPRISE) |
| `trialEndDate` | string (ISO date) \| null | Trial end date |
| `subscriptionEndDate` | string (ISO date) \| null | Subscription end date |

### Pagination Object | كائن الترقيم

| Field | Type | Description |
|-------|------|-------------|
| `page` | integer | Current page number |
| `limit` | integer | Number of items per page |
| `total` | integer | Total number of leads |
| `totalPages` | integer | Total number of pages |

---

## 2. Update Lead Status | تحديث حالة الليد

Update the status of a lead with optional notes.

تحديث حالة الليد مع إمكانية إضافة ملاحظات.

### Endpoint

```
PUT /api/v1/admin/leads/:id/status
```

### Headers

```
Authorization: Bearer <access_token>
Content-Type: application/json
```

### URL Parameters

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `id` | string (UUID) | Yes | Lead ID |

### Request Body | جسم الطلب

```json
{
  "status": "CONTACTED",
  "notes": "تم التواصل مع العميل عبر الهاتف. أعرب عن اهتمامه بالاشتراك في الخطة PRO."
}
```

### Request Fields | حقول الطلب

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `status` | string | Yes | New status (see [Lead Statuses](#lead-statuses)) |
| `notes` | string | No | Optional notes about the status change |

### Example Request | مثال على الطلب

```bash
curl -X PUT "https://workflow.anmka.com/api/v1/admin/leads/uuid-here/status" \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "status": "CONTACTED",
    "notes": "تم التواصل مع العميل"
  }'
```

### Response Structure | هيكل الاستجابة

```json
{
  "success": true,
  "message": "Lead status updated",
  "data": {
    "id": "uuid",
    "userId": "uuid",
    "companyId": "uuid",
    "name": "أحمد محمد",
    "email": "ahmed@example.com",
    "phone": "+201234567890",
    "companyName": "شركة أحمد",
    "status": "CONTACTED",
    "notes": "تم التواصل مع العميل",
    "source": "signup",
    "convertedAt": null,
    "subscriptionId": null,
    "createdAt": "2024-01-15T10:30:00.000Z",
    "updatedAt": "2024-01-15T11:45:00.000Z"
  }
}
```

### Error Responses | استجابات الأخطاء

#### 400 Bad Request

```json
{
  "success": false,
  "error": {
    "message": "Status is required"
  }
}
```

#### 404 Not Found

```json
{
  "success": false,
  "error": {
    "message": "Lead not found"
  }
}
```

---

## Lead Statuses | حالات الليدز

The following statuses are available for leads:

الحالات التالية متاحة للليدز:

| Status | Description | بالعربية |
|--------|-------------|----------|
| `NEW` | New lead, not yet contacted | جديد - لم يتم التواصل بعد |
| `CONTACTED` | Lead has been contacted | تم التواصل - تم التواصل مع العميل |
| `QUALIFIED` | Lead is qualified (interested) | مؤهل - العميل مهتم |
| `CONVERTED` | Lead converted to paying customer | تم التحويل - أصبح عميلاً مدفوعاً |
| `LOST` | Lead is not interested or lost | فاقد - العميل غير مهتم أو فقد |

### Status Flow | تدفق الحالات

```
NEW → CONTACTED → QUALIFIED → CONVERTED
              ↓
            LOST
```

### Notes | ملاحظات

- When status is set to `CONVERTED`, the `convertedAt` field is automatically set to the current date/time
- Status can be changed directly to any valid status (no strict flow enforcement)
- Use `notes` field to track details about status changes

---

## Examples | أمثلة

### JavaScript/Node.js

```javascript
const axios = require('axios');

const API_BASE_URL = 'https://workflow.anmka.com/api/v1/admin';
const ACCESS_TOKEN = 'YOUR_ACCESS_TOKEN';

// Get all leads
async function getLeads(page = 1, limit = 50, status = 'all') {
  try {
    const response = await axios.get(`${API_BASE_URL}/leads`, {
      headers: {
        'Authorization': `Bearer ${ACCESS_TOKEN}`,
        'Content-Type': 'application/json'
      },
      params: {
        page,
        limit,
        status,
        sortBy: 'createdAt',
        sortOrder: 'desc'
      }
    });

    return response.data;
  } catch (error) {
    console.error('Error fetching leads:', error.response?.data || error.message);
    throw error;
  }
}

// Update lead status
async function updateLeadStatus(leadId, status, notes = null) {
  try {
    const response = await axios.put(
      `${API_BASE_URL}/leads/${leadId}/status`,
      {
        status,
        notes
      },
      {
        headers: {
          'Authorization': `Bearer ${ACCESS_TOKEN}`,
          'Content-Type': 'application/json'
        }
      }
    );

    return response.data;
  } catch (error) {
    console.error('Error updating lead status:', error.response?.data || error.message);
    throw error;
  }
}

// Usage example
async function main() {
  // Get all new leads
  const leadsData = await getLeads(1, 50, 'NEW');
  console.log(`Total leads: ${leadsData.pagination.total}`);
  console.log(`Current page: ${leadsData.pagination.page}`);
  
  // Process each lead
  for (const lead of leadsData.data) {
    console.log(`Processing lead: ${lead.name} (${lead.email})`);
    
    // Update status to CONTACTED
    await updateLeadStatus(lead.id, 'CONTACTED', 'تم معالجته في النظام الخارجي');
    
    // Wait a bit to avoid rate limiting
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
}

main().catch(console.error);
```

### PHP

```php
<?php

function getLeads($accessToken, $page = 1, $limit = 50, $status = 'all') {
    $url = "https://workflow.anmka.com/api/v1/admin/leads?" . http_build_query([
        'page' => $page,
        'limit' => $limit,
        'status' => $status,
        'sortBy' => 'createdAt',
        'sortOrder' => 'desc'
    ]);
    
    $ch = curl_init($url);
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_HTTPHEADER, [
        "Authorization: Bearer {$accessToken}",
        "Content-Type: application/json"
    ]);
    
    $response = curl_exec($ch);
    $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    
    if ($httpCode === 200) {
        return json_decode($response, true);
    } else {
        throw new Exception("API request failed with status code: {$httpCode}");
    }
}

function updateLeadStatus($accessToken, $leadId, $status, $notes = null) {
    $url = "https://workflow.anmka.com/api/v1/admin/leads/{$leadId}/status";
    
    $data = ['status' => $status];
    if ($notes) {
        $data['notes'] = $notes;
    }
    
    $ch = curl_init($url);
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($data));
    curl_setopt($ch, CURLOPT_HTTPHEADER, [
        "Authorization: Bearer {$accessToken}",
        "Content-Type: application/json"
    ]);
    curl_setopt($ch, CURLOPT_CUSTOMREQUEST, 'PUT');
    
    $response = curl_exec($ch);
    $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    
    if ($httpCode === 200) {
        return json_decode($response, true);
    } else {
        throw new Exception("API request failed with status code: {$httpCode}");
    }
}

// Usage
$accessToken = 'YOUR_ACCESS_TOKEN';

try {
    // Get new leads
    $leadsData = getLeads($accessToken, 1, 50, 'NEW');
    echo "Total leads: " . $leadsData['pagination']['total'] . "\n";
    
    // Process each lead
    foreach ($leadsData['data'] as $lead) {
        echo "Processing lead: {$lead['name']} ({$lead['email']})\n";
        
        // Update status
        updateLeadStatus($accessToken, $lead['id'], 'CONTACTED', 'تم معالجته');
        
        // Wait to avoid rate limiting
        sleep(1);
    }
} catch (Exception $e) {
    echo "Error: " . $e->getMessage() . "\n";
}
?>
```

### Python

```python
import requests
import time

API_BASE_URL = 'https://workflow.anmka.com/api/v1/admin'
ACCESS_TOKEN = 'YOUR_ACCESS_TOKEN'

def get_leads(page=1, limit=50, status='all'):
    """Get leads from API"""
    url = f"{API_BASE_URL}/leads"
    headers = {
        'Authorization': f'Bearer {ACCESS_TOKEN}',
        'Content-Type': 'application/json'
    }
    params = {
        'page': page,
        'limit': limit,
        'status': status,
        'sortBy': 'createdAt',
        'sortOrder': 'desc'
    }
    
    response = requests.get(url, headers=headers, params=params)
    response.raise_for_status()
    return response.json()

def update_lead_status(lead_id, status, notes=None):
    """Update lead status"""
    url = f"{API_BASE_URL}/leads/{lead_id}/status"
    headers = {
        'Authorization': f'Bearer {ACCESS_TOKEN}',
        'Content-Type': 'application/json'
    }
    data = {'status': status}
    if notes:
        data['notes'] = notes
    
    response = requests.put(url, headers=headers, json=data)
    response.raise_for_status()
    return response.json()

# Usage
if __name__ == '__main__':
    try:
        # Get new leads
        leads_data = get_leads(page=1, limit=50, status='NEW')
        print(f"Total leads: {leads_data['pagination']['total']}")
        
        # Process each lead
        for lead in leads_data['data']:
            print(f"Processing lead: {lead['name']} ({lead['email']})")
            
            # Update status
            update_lead_status(lead['id'], 'CONTACTED', 'تم معالجته في النظام الخارجي')
            
            # Wait to avoid rate limiting
            time.sleep(1)
            
    except requests.exceptions.RequestException as e:
        print(f"Error: {e}")
```

---

## Periodic Integration | التكامل الدوري

To fetch leads periodically and update their status, you can use a scheduled job (cron, task scheduler, etc.).

للحصول على الليدز بشكل دوري وتحديث حالتها، يمكنك استخدام وظيفة مجدولة (cron، جدولة المهام، إلخ).

### Cron Job Example | مثال على Cron Job

```bash
# Run every hour to fetch new leads
0 * * * * /usr/bin/php /path/to/your/script.php

# Run every 30 minutes
*/30 * * * * /usr/bin/node /path/to/your/script.js

# Run every day at 9 AM
0 9 * * * /usr/bin/python3 /path/to/your/script.py
```

### Scheduled Script Example | مثال على السكريبت المجدول

```javascript
// periodic-leads-sync.js
const axios = require('axios');

const API_BASE_URL = 'https://workflow.anmka.com/api/v1/admin';
const ACCESS_TOKEN = process.env.ADMIN_ACCESS_TOKEN;

async function syncLeads() {
  try {
    console.log(`[${new Date().toISOString()}] Starting leads sync...`);
    
    // Get all new leads
    let page = 1;
    let hasMore = true;
    let totalProcessed = 0;
    
    while (hasMore) {
      const response = await axios.get(`${API_BASE_URL}/leads`, {
        headers: {
          'Authorization': `Bearer ${ACCESS_TOKEN}`,
          'Content-Type': 'application/json'
        },
        params: {
          page,
          limit: 50,
          status: 'NEW',
          sortBy: 'createdAt',
          sortOrder: 'desc'
        }
      });
      
      const { data, pagination } = response.data;
      
      // Process each lead
      for (const lead of data) {
        console.log(`Processing lead: ${lead.name} (${lead.email})`);
        
        // Your business logic here
        // Example: Update status based on some condition
        const shouldContact = /* your logic */;
        
        if (shouldContact) {
          await axios.put(
            `${API_BASE_URL}/leads/${lead.id}/status`,
            {
              status: 'CONTACTED',
              notes: 'تم معالجته تلقائياً من النظام الخارجي'
            },
            {
              headers: {
                'Authorization': `Bearer ${ACCESS_TOKEN}`,
                'Content-Type': 'application/json'
              }
            }
          );
          console.log(`Updated lead ${lead.id} to CONTACTED`);
        }
        
        totalProcessed++;
        
        // Rate limiting
        await new Promise(resolve => setTimeout(resolve, 500));
      }
      
      // Check if there are more pages
      hasMore = page < pagination.totalPages;
      page++;
    }
    
    console.log(`[${new Date().toISOString()}] Sync completed. Processed ${totalProcessed} leads.`);
    
  } catch (error) {
    console.error(`[${new Date().toISOString()}] Error syncing leads:`, error.response?.data || error.message);
    process.exit(1);
  }
}

// Run immediately
syncLeads();

// Also run every hour
setInterval(syncLeads, 60 * 60 * 1000);
```

### Environment Variables | متغيرات البيئة

Create a `.env` file or set environment variables:

```env
ADMIN_ACCESS_TOKEN=your_access_token_here
API_BASE_URL=https://workflow.anmka.com/api/v1/admin
```

### Best Practices | أفضل الممارسات

1. **Rate Limiting**: Add delays between API calls to avoid overwhelming the server
2. **Error Handling**: Implement retry logic for failed requests
3. **Logging**: Log all operations for debugging and auditing
4. **Pagination**: Always handle pagination properly to get all leads
5. **Idempotency**: Make sure status updates are idempotent (can be safely repeated)

---

## Complete Request/Response Examples | أمثلة كاملة للطلب والاستجابة

### Example 1: Get All New Leads | مثال 1: الحصول على جميع الليدز الجديدة

**Request:**

```http
GET /api/v1/admin/leads?page=1&limit=50&status=NEW&sortBy=createdAt&sortOrder=desc HTTP/1.1
Host: workflow.anmka.com
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
Content-Type: application/json
```

**Response:**

```json
{
  "success": true,
  "data": [
    {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "userId": "660e8400-e29b-41d4-a716-446655440001",
      "companyId": "770e8400-e29b-41d4-a716-446655440002",
      "name": "أحمد محمد علي",
      "email": "ahmed@example.com",
      "phone": "+201234567890",
      "companyName": "شركة أحمد للتجارة",
      "status": "NEW",
      "notes": null,
      "source": "signup",
      "convertedAt": null,
      "subscriptionId": null,
      "createdAt": "2024-01-15T10:30:00.000Z",
      "updatedAt": "2024-01-15T10:30:00.000Z",
      "company": {
        "id": "770e8400-e29b-41d4-a716-446655440002",
        "name": "شركة أحمد للتجارة",
        "plan": "TRIAL",
        "trialEndDate": "2024-01-31T23:59:59.000Z",
        "subscriptionEndDate": null
      }
    },
    {
      "id": "550e8400-e29b-41d4-a716-446655440003",
      "userId": "660e8400-e29b-41d4-a716-446655440004",
      "companyId": "770e8400-e29b-41d4-a716-446655440005",
      "name": "فاطمة السيد",
      "email": "fatima@example.com",
      "phone": "+201987654321",
      "companyName": "مؤسسة فاطمة للخدمات",
      "status": "NEW",
      "notes": null,
      "source": "signup",
      "convertedAt": null,
      "subscriptionId": null,
      "createdAt": "2024-01-14T08:20:00.000Z",
      "updatedAt": "2024-01-14T08:20:00.000Z",
      "company": {
        "id": "770e8400-e29b-41d4-a716-446655440005",
        "name": "مؤسسة فاطمة للخدمات",
        "plan": "TRIAL",
        "trialEndDate": "2024-01-30T23:59:59.000Z",
        "subscriptionEndDate": null
      }
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 50,
    "total": 25,
    "totalPages": 1
  }
}
```

### Example 2: Update Lead Status | مثال 2: تحديث حالة الليد

**Request:**

```http
PUT /api/v1/admin/leads/550e8400-e29b-41d4-a716-446655440000/status HTTP/1.1
Host: workflow.anmka.com
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
Content-Type: application/json

{
  "status": "CONTACTED",
  "notes": "تم التواصل مع العميل عبر الهاتف. أعرب عن اهتمامه بالاشتراك في الخطة PRO. سيتصل مرة أخرى الأسبوع القادم."
}
```

**Response:**

```json
{
  "success": true,
  "message": "Lead status updated",
  "data": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "userId": "660e8400-e29b-41d4-a716-446655440001",
    "companyId": "770e8400-e29b-41d4-a716-446655440002",
    "name": "أحمد محمد علي",
    "email": "ahmed@example.com",
    "phone": "+201234567890",
    "companyName": "شركة أحمد للتجارة",
    "status": "CONTACTED",
    "notes": "تم التواصل مع العميل عبر الهاتف. أعرب عن اهتمامه بالاشتراك في الخطة PRO. سيتصل مرة أخرى الأسبوع القادم.",
    "source": "signup",
    "convertedAt": null,
    "subscriptionId": null,
    "createdAt": "2024-01-15T10:30:00.000Z",
    "updatedAt": "2024-01-15T14:45:30.000Z"
  }
}
```

### Example 3: Convert Lead | مثال 3: تحويل الليد

**Request:**

```http
PUT /api/v1/admin/leads/550e8400-e29b-41d4-a716-446655440000/status HTTP/1.1
Host: workflow.anmka.com
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
Content-Type: application/json

{
  "status": "CONVERTED",
  "notes": "العميل اشترك في الخطة PRO. تم تفعيل الاشتراك بنجاح."
}
```

**Response:**

```json
{
  "success": true,
  "message": "Lead status updated",
  "data": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "userId": "660e8400-e29b-41d4-a716-446655440001",
    "companyId": "770e8400-e29b-41d4-a716-446655440002",
    "name": "أحمد محمد علي",
    "email": "ahmed@example.com",
    "phone": "+201234567890",
    "companyName": "شركة أحمد للتجارة",
    "status": "CONVERTED",
    "notes": "العميل اشترك في الخطة PRO. تم تفعيل الاشتراك بنجاح.",
    "source": "signup",
    "convertedAt": "2024-01-15T15:20:00.000Z",
    "subscriptionId": "880e8400-e29b-41d4-a716-446655440006",
    "createdAt": "2024-01-15T10:30:00.000Z",
    "updatedAt": "2024-01-15T15:20:00.000Z"
  }
}
```

---

## Error Responses | استجابات الأخطاء

### 401 Unauthorized

```json
{
  "success": false,
  "error": {
    "message": "Unauthorized"
  }
}
```

### 403 Forbidden

```json
{
  "success": false,
  "error": {
    "message": "Forbidden - Super Admin access required"
  }
}
```

### 400 Bad Request

```json
{
  "success": false,
  "error": {
    "message": "Status is required"
  }
}
```

### 404 Not Found

```json
{
  "success": false,
  "error": {
    "message": "Lead not found"
  }
}
```

### 500 Internal Server Error

```json
{
  "success": false,
  "error": {
    "message": "Internal server error"
  }
}
```

---

## Notes | ملاحظات

1. **Authentication**: All endpoints require a valid Bearer token for `admin@workflow.anmka.com`
2. **Authorization**: Only users with `SUPER_ADMIN` role can access these endpoints
3. **Rate Limiting**: Add delays between requests when processing multiple leads
4. **Pagination**: Always handle pagination properly when fetching large datasets
5. **Status Updates**: Status updates are logged and can be tracked via the `updatedAt` field
6. **Conversion**: When a lead is marked as `CONVERTED`, the `convertedAt` field is automatically set

---

## Version | الإصدار

**Version**: 1.0.0  
**Last Updated**: 2024-06-30  
**Company**: admin@workflow.anmka.com

---

## Support | الدعم

For questions or issues related to this API, please contact the Anmka development team.

للأسئلة أو المشاكل المتعلقة بهذا الـ API، يرجى الاتصال بفريق تطوير Anmka.

