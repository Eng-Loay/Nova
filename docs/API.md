# API Documentation

## Base URL
```
http://localhost:5000/api/v1
```

## Authentication

All protected endpoints require a Bearer token in the Authorization header:

```
Authorization: Bearer <access_token>
```

---

## Auth Endpoints

### Register
```http
POST /auth/register
```

**Request Body:**
```json
{
  "email": "user@example.com",
  "password": "Password123",
  "name": "John Doe",
  "companyName": "Acme Inc" // optional
}
```

**Response:**
```json
{
  "success": true,
  "message": "Registration successful",
  "data": {
    "user": {
      "id": "uuid",
      "email": "user@example.com",
      "name": "John Doe",
      "role": "ADMIN",
      "companyId": "uuid"
    },
    "accessToken": "jwt-token"
  }
}
```

### Login
```http
POST /auth/login
```

**Request Body:**
```json
{
  "email": "user@example.com",
  "password": "Password123"
}
```

### Refresh Token
```http
POST /auth/refresh
```

**Request Body:**
```json
{
  "refreshToken": "refresh-token"
}
```

### Get Profile
```http
GET /auth/me
```

### Logout
```http
POST /auth/logout
```

---

## AI Endpoints

### Generate Response
```http
POST /ai/respond
```

**Request Body:**
```json
{
  "companyId": "uuid",
  "message": "What are your business hours?",
  "conversationId": "uuid", // optional
  "userIdentifier": "user123", // optional
  "channelType": "WEB" // WEB, WHATSAPP, FACEBOOK, API
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "conversationId": "uuid",
    "message": "Our business hours are Monday to Friday...",
    "tokens": 150,
    "responseTime": 1200
  }
}
```

### Preview Chat (Dashboard)
```http
POST /ai/preview
```

**Request Body:**
```json
{
  "message": "Hello",
  "history": [
    { "role": "user", "content": "Hi" },
    { "role": "assistant", "content": "Hello! How can I help?" }
  ]
}
```

### Get Available Models
```http
GET /ai/models
```

### Test API Key
```http
POST /ai/test-key
```

**Request Body:**
```json
{
  "apiKey": "sk-..."
}
```

### Widget Endpoint (Public)
```http
POST /ai/widget/:companySlug
```

**Request Body:**
```json
{
  "message": "Hello",
  "sessionId": "session-123"
}
```

---

## Company Endpoints

### Get Current Company
```http
GET /companies/current
```

### Update Company
```http
PUT /companies/:id
```

**Request Body:**
```json
{
  "name": "Company Name",
  "industry": "Technology",
  "description": "About the company",
  "email": "contact@company.com",
  "phone": "+1234567890",
  "website": "https://company.com",
  "address": "123 Main St",
  "city": "San Francisco",
  "country": "USA",
  "timezone": "America/Los_Angeles",
  "businessHours": {
    "monday": { "open": "09:00", "close": "17:00" },
    "saturday": { "closed": true }
  }
}
```

### Update AI Settings
```http
PUT /companies/:id/ai-settings
```

**Request Body:**
```json
{
  "openaiApiKey": "sk-...",
  "aiModel": "gpt-4-turbo-preview",
  "aiTemperature": 0.7,
  "aiMaxTokens": 2048,
  "aiMemoryEnabled": true,
  "systemPrompt": "Custom prompt..."
}
```

### Upload Logo
```http
POST /companies/:id/logo
Content-Type: multipart/form-data
```

### Get Statistics
```http
GET /companies/:id/stats
```

---

## Knowledge Base Endpoints

### List Entries
```http
GET /knowledge-base?page=1&limit=20&search=term&category=FAQ
```

### Get Entry
```http
GET /knowledge-base/:id
```

### Create Entry
```http
POST /knowledge-base
```

**Request Body:**
```json
{
  "title": "Return Policy",
  "content": "Our return policy details...",
  "category": "Policies",
  "tags": "returns,refund",
  "priority": 5
}
```

### Update Entry
```http
PUT /knowledge-base/:id
```

### Toggle Active
```http
PUT /knowledge-base/:id/toggle
```

### Delete Entry
```http
DELETE /knowledge-base/:id
```

### Bulk Import
```http
POST /knowledge-base/bulk
```

**Request Body:**
```json
{
  "entries": [
    {
      "title": "Entry 1",
      "content": "Content 1",
      "category": "FAQ"
    }
  ]
}
```

### Export All
```http
GET /knowledge-base/export
```

---

## Conversation Endpoints

### List Conversations
```http
GET /conversations?page=1&limit=20&channelType=WHATSAPP&status=ACTIVE
```

### Get Conversation
```http
GET /conversations/:id
```

### Get Messages
```http
GET /conversations/:id/messages?page=1&limit=50
```

### Update Status
```http
PUT /conversations/:id/status
```

**Request Body:**
```json
{
  "status": "CLOSED"
}
```

### Mark Resolved
```http
PUT /conversations/:id/resolve
```

### Get Statistics
```http
GET /conversations/stats?days=7
```

### Delete Conversation
```http
DELETE /conversations/:id
```

---

## Channel Endpoints

### List Channels
```http
GET /channels
```

### WhatsApp Status
```http
GET /channels/whatsapp/status
```

**Response:**
```json
{
  "success": true,
  "data": {
    "status": "connected",
    "phoneNumber": "1234567890",
    "name": "Business Account"
  }
}
```

### Connect WhatsApp
```http
POST /channels/whatsapp/connect
```

### Disconnect WhatsApp
```http
POST /channels/whatsapp/disconnect
```

### Get QR Code
```http
GET /channels/whatsapp/qr
```

### Send WhatsApp Message
```http
POST /channels/whatsapp/send
```

**Request Body:**
```json
{
  "phoneNumber": "+1234567890",
  "message": "Hello!"
}
```

### Facebook Status
```http
GET /channels/facebook/status
```

### Connect Facebook
```http
POST /channels/facebook/connect
```

**Request Body:**
```json
{
  "accessToken": "page-access-token",
  "pageId": "page-id"
}
```

### Disconnect Facebook
```http
POST /channels/facebook/disconnect
```

---

## Product Endpoints

### List Products
```http
GET /products?page=1&limit=20&search=term&category=Electronics
```

### Get Product
```http
GET /products/:id
```

### Create Product
```http
POST /products
```

**Request Body:**
```json
{
  "externalId": "SKU-001",
  "title": "Product Name",
  "description": "Product description",
  "price": 99.99,
  "currency": "USD",
  "image": "https://...",
  "category": "Electronics",
  "inStock": true
}
```

### Update Product
```http
PUT /products/:id
```

### Delete Product
```http
DELETE /products/:id
```

### Bulk Import
```http
POST /products/bulk
```

**Request Body:**
```json
{
  "products": [
    {
      "externalId": "SKU-001",
      "title": "Product 1",
      "price": 99.99
    }
  ]
}
```

### Sync from API
```http
POST /products/sync
```

**Request Body:**
```json
{
  "apiUrl": "https://api.store.com/products",
  "apiKey": "api-key"
}
```

---

## Dashboard Endpoints

### Get Overview
```http
GET /dashboard/overview
```

**Response:**
```json
{
  "success": true,
  "data": {
    "conversations": {
      "total": 1500,
      "today": 45,
      "active": 12
    },
    "messages": {
      "total": 25000,
      "today": 320
    },
    "knowledgeBase": 25,
    "products": 150,
    "channels": [
      { "type": "WHATSAPP", "status": "CONNECTED" },
      { "type": "FACEBOOK", "status": "DISCONNECTED" }
    ]
  }
}
```

### Get Analytics
```http
GET /dashboard/analytics?days=7
```

### Get Recent Conversations
```http
GET /dashboard/recent-conversations?limit=10
```

### Get Activity Log
```http
GET /dashboard/activity-log?limit=20
```

---

## Webhook Endpoints

### List Webhooks
```http
GET /webhooks
```

### Create Webhook
```http
POST /webhooks
```

**Request Body:**
```json
{
  "url": "https://your-server.com/webhook",
  "events": ["conversation.created", "message.received"]
}
```

**Response includes secret for signature verification.**

### Test Webhook
```http
POST /webhooks/:id/test
```

### Regenerate Secret
```http
POST /webhooks/:id/regenerate-secret
```

### Delete Webhook
```http
DELETE /webhooks/:id
```

---

## WebSocket Events

Connect to: `ws://localhost:5000`

### Authentication
```javascript
socket.emit('join:company', companyId);
```

### Preview Chat
```javascript
// Send message
socket.emit('preview:message', {
  companyId: 'uuid',
  message: 'Hello',
  history: []
});

// Receive response
socket.on('preview:response', (data) => {
  console.log(data.message);
});

// Typing indicator
socket.on('preview:typing', (data) => {
  console.log(data.isTyping);
});
```

### WhatsApp Events
```javascript
socket.on('whatsapp:qr', (data) => {
  // Display QR code: data.qr
});

socket.on('whatsapp:ready', (data) => {
  // Connected: data.phoneNumber
});

socket.on('whatsapp:disconnected', (data) => {
  // Handle disconnection
});
```

### Conversation Updates
```javascript
socket.on('conversation:update', (data) => {
  // New message: data.conversationId, data.lastMessage
});
```

---

## Error Responses

All errors follow this format:

```json
{
  "success": false,
  "error": {
    "code": "ERROR_CODE",
    "message": "Human readable message",
    "details": [] // Optional validation errors
  }
}
```

### Common Error Codes

| Code | HTTP Status | Description |
|------|-------------|-------------|
| UNAUTHORIZED | 401 | Missing or invalid token |
| FORBIDDEN | 403 | Insufficient permissions |
| NOT_FOUND | 404 | Resource not found |
| VALIDATION_ERROR | 400 | Invalid input data |
| DUPLICATE_ENTRY | 409 | Resource already exists |
| INTERNAL_ERROR | 500 | Server error |

---

## Rate Limiting

- Default: 100 requests per 15 minutes per IP
- Returns `429 Too Many Requests` when exceeded

---

## Pagination

All list endpoints support pagination:

```http
GET /endpoint?page=1&limit=20
```

**Response:**
```json
{
  "success": true,
  "data": [...],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 100,
    "totalPages": 5,
    "hasNext": true,
    "hasPrev": false
  }
}
```








