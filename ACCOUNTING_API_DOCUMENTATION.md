# API Documentation - Accounting System Integration
# توثيق API - تكامل نظام الحسابات

**Endpoint**: `/api/v1/admin/accounting/data`  
**Method**: `GET`  
**Authentication**: Required (Bearer Token)  
**Authorization**: Super Admin Only

---

## Overview | نظرة عامة

This API endpoint provides comprehensive accounting data for integration with Anmka company's accounting system. It includes:
- Leads (registered clients without active subscriptions)
- Admin reports (sales, subscriptions, profits)
- Complete client account data
- Sales reports for clients with websites
- Profit calculations

يوفر هذا الـ endpoint بيانات محاسبية شاملة للتكامل مع نظام الحسابات الخاص بشركة Anmka. يتضمن:
- الليدز (العملاء المسجلين بدون اشتراكات نشطة)
- تقارير الإدارة (المبيعات، الاشتراكات، الأرباح)
- بيانات حسابات العملاء الكاملة
- تقارير المبيعات للعملاء الذين لديهم مواقع
- حسابات الأرباح

---

## Request | الطلب

### Headers

```
Authorization: Bearer <access_token>
Content-Type: application/json
```

### Query Parameters

| Parameter | Type | Required | Default | Description |
|-----------|------|----------|---------|-------------|
| `days` | integer | No | 30 | Number of days to include in the report (عدد الأيام المضمنة في التقرير) |

### Example Request

```bash
curl -X GET "https://workflow.anmka.com/api/v1/admin/accounting/data?days=30" \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN" \
  -H "Content-Type: application/json"
```

---

## Response Structure | هيكل الاستجابة

### Success Response (200 OK)

```json
{
  "success": true,
  "data": {
    "leads": {
      "total": 150,
      "data": [
        {
          "id": "uuid",
          "userId": "uuid",
          "companyId": "uuid",
          "name": "اسم العميل",
          "email": "client@example.com",
          "phone": "+201234567890",
          "companyName": "اسم الشركة",
          "status": "NEW",
          "notes": "ملاحظات",
          "source": "signup",
          "convertedAt": null,
          "subscriptionId": null,
          "createdAt": "2024-01-01T00:00:00.000Z",
          "updatedAt": "2024-01-01T00:00:00.000Z",
          "companyPlan": "TRIAL",
          "trialEndDate": "2024-01-31T00:00:00.000Z",
          "subscriptionEndDate": null
        }
      ]
    },
    "reports": {
      "totalRevenue": 50000.00,
      "totalRevenueEGP": 50000.00,
      "totalSubscriptions": 120,
      "activeSubscriptions": 85,
      "expiredSubscriptions": 35,
      "revenueByPlan": [
        {
          "plan": "BASIC",
          "revenue": 20000.00,
          "count": 60
        },
        {
          "plan": "PRO",
          "revenue": 25000.00,
          "count": 50
        },
        {
          "plan": "ENTERPRISE",
          "revenue": 5000.00,
          "count": 10
        }
      ],
      "monthlyRevenue": [
        {
          "month": "Jan 2024",
          "revenue": 8000.00
        },
        {
          "month": "Feb 2024",
          "revenue": 8500.00
        },
        {
          "month": "Mar 2024",
          "revenue": 9000.00
        },
        {
          "month": "Apr 2024",
          "revenue": 9500.00
        },
        {
          "month": "May 2024",
          "revenue": 10000.00
        },
        {
          "month": "Jun 2024",
          "revenue": 10500.00
        }
      ],
      "recentInvoices": [
        {
          "id": "uuid",
          "companyId": "uuid",
          "companyName": "اسم الشركة",
          "amount": 500.00,
          "status": "PAID",
          "createdAt": "2024-06-01T00:00:00.000Z"
        }
      ],
      "tokenStats": {
        "totalTokens": 1500000,
        "totalPromptTokens": 1050000,
        "totalCompletionTokens": 450000,
        "totalMessages": 5000,
        "tokenCostUSD": "562.50",
        "tokenCostEGP": "27806.25",
        "netProfitEGP": "22193.75",
        "exchangeRate": 49.45
      },
      "storeStats": {
        "totalStores": 50,
        "totalStoreSales": 250000.00,
        "totalStoreOrders": 500,
        "storeSubscriptionsRevenue": 25000.00
      }
    },
    "clients": {
      "total": 200,
      "data": [
        {
          "companyId": "uuid",
          "companyName": "اسم الشركة",
          "slug": "company-slug",
          "businessType": "ecommerce",
          "businessCategory": "retail",
          "plan": "PRO",
          "subscriptionStatus": "active",
          "trialEndDate": null,
          "subscriptionEndDate": "2024-12-31T00:00:00.000Z",
          "createdAt": "2024-01-01T00:00:00.000Z",
          "isActive": true,
          "users": [
            {
              "id": "uuid",
              "name": "اسم المستخدم",
              "email": "user@example.com",
              "phone": "+201234567890",
              "role": "ADMIN",
              "createdAt": "2024-01-01T00:00:00.000Z",
              "isActive": true
            }
          ],
          "subscriptions": [
            {
              "id": "uuid",
              "planName": "PRO",
              "planPrice": 500.00,
              "amount": 500.00,
              "status": "ACTIVE",
              "startDate": "2024-01-01T00:00:00.000Z",
              "endDate": "2024-12-31T00:00:00.000Z",
              "createdAt": "2024-01-01T00:00:00.000Z"
            }
          ],
          "website": {
            "hasWebsite": true,
            "isPublished": true,
            "isEnabled": true,
            "createdAt": "2024-01-05T00:00:00.000Z"
          },
          "sales": {
            "totalSales": 50000.00,
            "totalOrders": 100
          },
          "profit": {
            "totalSales": 50000.00,
            "subscriptionRevenue": 500.00,
            "netProfit": 49500.00
          }
        },
        {
          "companyId": "uuid",
          "companyName": "شركة أخرى",
          "slug": "another-company",
          "businessType": "services",
          "businessCategory": null,
          "plan": "TRIAL",
          "subscriptionStatus": "trial",
          "trialEndDate": "2024-07-01T00:00:00.000Z",
          "subscriptionEndDate": null,
          "createdAt": "2024-06-01T00:00:00.000Z",
          "isActive": true,
          "users": [],
          "subscriptions": [],
          "website": {
            "hasWebsite": false
          },
          "sales": null,
          "profit": null
        }
      ]
    },
    "metadata": {
      "generatedAt": "2024-06-30T12:00:00.000Z",
      "dateRange": {
        "startDate": "2024-06-01T00:00:00.000Z",
        "endDate": "2024-06-30T12:00:00.000Z",
        "days": 30
      },
      "exchangeRate": 49.45
    }
  }
}
```

---

## Response Fields Details | تفاصيل حقول الاستجابة

### 1. Leads (الليدز)

| Field | Type | Description |
|-------|------|-------------|
| `total` | integer | Total number of leads |
| `data` | array | Array of lead objects |

**Lead Object:**

| Field | Type | Description |
|-------|------|-------------|
| `id` | string (UUID) | Lead ID |
| `userId` | string (UUID) | User ID |
| `companyId` | string (UUID) | Company ID |
| `name` | string | Client name |
| `email` | string | Client email |
| `phone` | string | Client phone number |
| `companyName` | string | Company name |
| `status` | string | Lead status (NEW, CONTACTED, CONVERTED, LOST) |
| `notes` | string \| null | Lead notes |
| `source` | string | Lead source (signup, referral, etc.) |
| `convertedAt` | string (ISO date) \| null | Conversion date |
| `subscriptionId` | string (UUID) \| null | Associated subscription ID |
| `createdAt` | string (ISO date) | Creation date |
| `updatedAt` | string (ISO date) | Last update date |
| `companyPlan` | string | Company plan (TRIAL, BASIC, PRO, ENTERPRISE) |
| `trialEndDate` | string (ISO date) \| null | Trial end date |
| `subscriptionEndDate` | string (ISO date) \| null | Subscription end date |

### 2. Reports (التقارير)

| Field | Type | Description |
|-------|------|-------------|
| `totalRevenue` | number | Total revenue from subscriptions (EGP) |
| `totalRevenueEGP` | number | Total revenue in EGP |
| `totalSubscriptions` | integer | Total subscriptions in date range |
| `activeSubscriptions` | integer | Active subscriptions count |
| `expiredSubscriptions` | integer | Expired/Cancelled subscriptions count |
| `revenueByPlan` | array | Revenue breakdown by plan |
| `monthlyRevenue` | array | Monthly revenue for last 6 months |
| `recentInvoices` | array | Recent invoices (last 100) |
| `tokenStats` | object | Token usage and cost statistics |
| `storeStats` | object | Store/E-commerce statistics |

**Revenue by Plan:**

| Field | Type | Description |
|-------|------|-------------|
| `plan` | string | Plan name (BASIC, PRO, ENTERPRISE) |
| `revenue` | number | Total revenue from this plan |
| `count` | integer | Number of subscriptions for this plan |

**Monthly Revenue:**

| Field | Type | Description |
|-------|------|-------------|
| `month` | string | Month name (e.g., "Jan 2024") |
| `revenue` | number | Revenue for this month |

**Recent Invoice:**

| Field | Type | Description |
|-------|------|-------------|
| `id` | string (UUID) | Invoice ID |
| `companyId` | string (UUID) | Company ID |
| `companyName` | string | Company name |
| `amount` | number | Invoice amount |
| `status` | string | Invoice status (PAID, PENDING, REFUNDED) |
| `createdAt` | string (ISO date) | Creation date |

**Token Stats:**

| Field | Type | Description |
|-------|------|-------------|
| `totalTokens` | integer | Total tokens used |
| `totalPromptTokens` | integer | Total prompt tokens |
| `totalCompletionTokens` | integer | Total completion tokens |
| `totalMessages` | integer | Total messages processed |
| `tokenCostUSD` | string | Token cost in USD |
| `tokenCostEGP` | string | Token cost in EGP |
| `netProfitEGP` | string | Net profit (Revenue - Token Cost) |
| `exchangeRate` | number | USD to EGP exchange rate |

**Store Stats:**

| Field | Type | Description |
|-------|------|-------------|
| `totalStores` | integer | Total e-commerce stores |
| `totalStoreSales` | number | Total sales from stores |
| `totalStoreOrders` | integer | Total orders from stores |
| `storeSubscriptionsRevenue` | number | Revenue from store subscriptions |

### 3. Clients (العملاء)

| Field | Type | Description |
|-------|------|-------------|
| `total` | integer | Total number of clients |
| `data` | array | Array of client objects |

**Client Object:**

| Field | Type | Description |
|-------|------|-------------|
| `companyId` | string (UUID) | Company ID |
| `companyName` | string | Company name |
| `slug` | string | Company slug/identifier |
| `businessType` | string \| null | Business type (ecommerce, services, academy) |
| `businessCategory` | string \| null | Business category |
| `plan` | string | Current plan (TRIAL, BASIC, PRO, ENTERPRISE) |
| `subscriptionStatus` | string | Subscription status (active, trial, expired) |
| `trialEndDate` | string (ISO date) \| null | Trial end date |
| `subscriptionEndDate` | string (ISO date) \| null | Subscription end date |
| `createdAt` | string (ISO date) | Company creation date |
| `isActive` | boolean | Whether company is active |
| `users` | array | Array of user objects |
| `subscriptions` | array | Array of subscription objects |
| `website` | object | Website information |
| `sales` | object \| null | Sales data (for e-commerce companies) |
| `profit` | object \| null | Profit data (for e-commerce companies) |

**User Object:**

| Field | Type | Description |
|-------|------|-------------|
| `id` | string (UUID) | User ID |
| `name` | string | User name |
| `email` | string | User email |
| `phone` | string \| null | User phone |
| `role` | string | User role (ADMIN, USER, SUPER_ADMIN) |
| `createdAt` | string (ISO date) | Creation date |
| `isActive` | boolean | Whether user is active |

**Subscription Object:**

| Field | Type | Description |
|-------|------|-------------|
| `id` | string (UUID) | Subscription ID |
| `planName` | string \| null | Plan name |
| `planPrice` | number \| null | Plan price |
| `amount` | number | Subscription amount |
| `status` | string | Subscription status (ACTIVE, EXPIRED, CANCELLED) |
| `startDate` | string (ISO date) | Start date |
| `endDate` | string (ISO date) | End date |
| `createdAt` | string (ISO date) | Creation date |

**Website Object:**

| Field | Type | Description |
|-------|------|-------------|
| `hasWebsite` | boolean | Whether company has a website |
| `isPublished` | boolean | Whether website is published (if hasWebsite is true) |
| `isEnabled` | boolean | Whether website is enabled (if hasWebsite is true) |
| `createdAt` | string (ISO date) \| null | Website creation date (if hasWebsite is true) |

**Sales Object (for e-commerce companies):**

| Field | Type | Description |
|-------|------|-------------|
| `totalSales` | number | Total sales amount |
| `totalOrders` | integer | Total number of orders |

**Profit Object (for e-commerce companies):**

| Field | Type | Description |
|-------|------|-------------|
| `totalSales` | number | Total sales amount |
| `subscriptionRevenue` | number | Revenue from subscriptions |
| `netProfit` | number | Net profit (Total Sales - Subscription Revenue) |

### 4. Metadata (البيانات الوصفية)

| Field | Type | Description |
|-------|------|-------------|
| `generatedAt` | string (ISO date) | Report generation timestamp |
| `dateRange` | object | Date range information |
| `exchangeRate` | number | USD to EGP exchange rate used |

**Date Range:**

| Field | Type | Description |
|-------|------|-------------|
| `startDate` | string (ISO date) | Report start date |
| `endDate` | string (ISO date) | Report end date |
| `days` | integer | Number of days in range |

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

### 403 Forbidden (Not Super Admin)

```json
{
  "success": false,
  "error": {
    "message": "Forbidden - Super Admin access required"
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

1. **Authentication**: This endpoint requires a valid Bearer token in the Authorization header.
2. **Authorization**: Only users with `SUPER_ADMIN` role can access this endpoint.
3. **Date Range**: The `days` parameter determines how many days back to include in the report. Default is 30 days.
4. **Currency**: All amounts are in EGP (Egyptian Pound) unless specified otherwise.
5. **Exchange Rate**: The USD to EGP exchange rate is fixed at 49.45 (can be updated in the code).
6. **Performance**: This endpoint performs multiple database queries and may take a few seconds to respond, especially with large datasets.
7. **Pagination**: Currently, leads and clients are returned without pagination. Consider adding pagination for large datasets.
8. **Real-time Data**: The data is fetched in real-time from the database at the time of the request.

---

## Integration Example | مثال التكامل

### JavaScript/Node.js

```javascript
const axios = require('axios');

async function getAccountingData(days = 30) {
  try {
    const response = await axios.get('https://workflow.anmka.com/api/v1/admin/accounting/data', {
      params: { days },
      headers: {
        'Authorization': `Bearer ${process.env.ACCESS_TOKEN}`,
        'Content-Type': 'application/json'
      }
    });

    const { leads, reports, clients, metadata } = response.data.data;

    // Process leads
    console.log(`Total Leads: ${leads.total}`);
    leads.data.forEach(lead => {
      console.log(`Lead: ${lead.name} - ${lead.email} - Status: ${lead.status}`);
    });

    // Process reports
    console.log(`Total Revenue: ${reports.totalRevenueEGP} EGP`);
    console.log(`Active Subscriptions: ${reports.activeSubscriptions}`);
    console.log(`Net Profit: ${reports.tokenStats.netProfitEGP} EGP`);

    // Process clients
    console.log(`Total Clients: ${clients.total}`);
    clients.data.forEach(client => {
      console.log(`Client: ${client.companyName} - Status: ${client.subscriptionStatus}`);
      if (client.sales) {
        console.log(`  Sales: ${client.sales.totalSales} EGP`);
        console.log(`  Orders: ${client.sales.totalOrders}`);
      }
    });

    return response.data;
  } catch (error) {
    console.error('Error fetching accounting data:', error.response?.data || error.message);
    throw error;
  }
}

// Usage
getAccountingData(30)
  .then(data => {
    // Integrate with your accounting system
    // Send to your accounting API, save to database, etc.
  })
  .catch(error => {
    console.error('Failed to get accounting data:', error);
  });
```

### PHP

```php
<?php

function getAccountingData($accessToken, $days = 30) {
    $url = "https://workflow.anmka.com/api/v1/admin/accounting/data?days={$days}";
    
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
        $data = json_decode($response, true);
        return $data['data'];
    } else {
        throw new Exception("API request failed with status code: {$httpCode}");
    }
}

// Usage
try {
    $accountingData = getAccountingData('YOUR_ACCESS_TOKEN', 30);
    
    // Process the data
    $leads = $accountingData['leads'];
    $reports = $accountingData['reports'];
    $clients = $accountingData['clients'];
    
    // Integrate with your accounting system
    // Send to your accounting API, save to database, etc.
    
} catch (Exception $e) {
    echo "Error: " . $e->getMessage();
}
?>
```

### Python

```python
import requests
import json

def get_accounting_data(access_token, days=30):
    url = f"https://workflow.anmka.com/api/v1/admin/accounting/data"
    headers = {
        "Authorization": f"Bearer {access_token}",
        "Content-Type": "application/json"
    }
    params = {"days": days}
    
    response = requests.get(url, headers=headers, params=params)
    response.raise_for_status()
    
    data = response.json()
    return data["data"]

# Usage
try:
    accounting_data = get_accounting_data("YOUR_ACCESS_TOKEN", 30)
    
    leads = accounting_data["leads"]
    reports = accounting_data["reports"]
    clients = accounting_data["clients"]
    
    print(f"Total Leads: {leads['total']}")
    print(f"Total Revenue: {reports['totalRevenueEGP']} EGP")
    print(f"Total Clients: {clients['total']}")
    
    # Integrate with your accounting system
    # Send to your accounting API, save to database, etc.
    
except requests.exceptions.RequestException as e:
    print(f"Error: {e}")
```

---

## Version | الإصدار

**Version**: 1.0.0  
**Last Updated**: 2024-06-30  
**Author**: Anmka Development Team

---

## Support | الدعم

For questions or issues related to this API, please contact the Anmka development team.

للأسئلة أو المشاكل المتعلقة بهذا الـ API، يرجى الاتصال بفريق تطوير Anmka.

