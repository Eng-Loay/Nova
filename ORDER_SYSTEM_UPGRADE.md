# Chatbot Order System Upgrade

## Overview

This document describes the comprehensive upgrade to the chatbot order system for WhatsApp and Facebook Messenger. The upgrade includes:

1. **Message Delivery Fixes** - Retry logic, fallback handling, delivery tracking
2. **Image Handling** - Store customer images in orders, display in admin panel
3. **Incomplete Order Detection** - Detect and handle existing incomplete orders
4. **Real Order Closure** - Proper order completion with confirmation tracking
5. **Repeated Orders Logic** - Fresh orders with customer info reuse
6. **Cross-Platform Support** - Consistent behavior across WhatsApp & Facebook
7. **Robust State Management** - Full conversation state tracking

---

## Order Flow Diagram

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           ORDER FLOW LIFECYCLE                               │
└─────────────────────────────────────────────────────────────────────────────┘

[User Message Received]
         │
         ▼
┌─────────────────────┐
│ Get/Create          │
│ Conversation State  │
└─────────────────────┘
         │
         ▼
┌─────────────────────┐     Yes    ┌─────────────────────┐
│ Has Images?         │──────────▶│ Store Images in     │
│                     │           │ Conversation State  │
└─────────────────────┘           └─────────────────────┘
         │                                  │
         │ No                               │
         ▼                                  ▼
┌─────────────────────┐     Yes    ┌─────────────────────┐
│ Has Incomplete      │──────────▶│ Ask: Continue or    │
│ Order?              │           │ New Order?          │
└─────────────────────┘           └─────────────────────┘
         │                                  │
         │ No                               ▼
         │                        ┌─────────────────────┐
         │                        │ User Response       │
         │                        └─────────────────────┘
         │                                  │
         │           ┌────────────────────────────────────┐
         │           │                                    │
         │           ▼                                    ▼
         │   [Continue]                           [New Order]
         │   Keep existing state                  Clear items/images
         │   Resume order collection              Start fresh
         │           │                                    │
         │           └──────────────┬─────────────────────┘
         │                          │
         ▼                          ▼
┌─────────────────────────────────────────┐
│          AI Process Message             │
│  - Generate Response                    │
│  - Check for Order Completion Intent    │
│  - Extract Order Information            │
└─────────────────────────────────────────┘
         │
         ▼
┌─────────────────────┐
│ Has Complete        │     Yes
│ Order Info?         │──────────▶ [Show Confirmation Summary]
└─────────────────────┘                    │
         │                                 ▼
         │ No                    ┌─────────────────────┐
         │                       │ Wait for Customer   │
         │                       │ Confirmation        │
         │                       └─────────────────────┘
         │                                 │
         │                                 ▼
         │                       ┌─────────────────────┐
         │                       │ Customer Says "أكد" │
         │                       │ or Confirms         │
         │                       └─────────────────────┘
         │                                 │
         │                                 ▼
         │                       ┌─────────────────────┐
         │                       │ Create Order in DB  │
         │                       │ - Status: PENDING   │
         │                       │ - confirmedAt: NOW  │
         │                       │ - Include Images    │
         │                       └─────────────────────┘
         │                                 │
         │                                 ▼
         │                       ┌─────────────────────┐
         │                       │ Update Conv State   │
         │                       │ - Status: COMPLETED │
         │                       │ - Cache Customer    │
         │                       │   Details           │
         │                       └─────────────────────┘
         │                                 │
         │                                 ▼
         │                       ┌─────────────────────┐
         │                       │ Send Confirmation   │
         │                       │ Message w/ Order #  │
         │                       └─────────────────────┘
         │                                 │
         │                                 │
         ▼                                 ▼
┌─────────────────────────────────────────────────────────┐
│              SEND RESPONSE TO USER                       │
│  - Use Message Delivery Service                          │
│  - Automatic Retry on Failure (3 attempts)               │
│  - Log Delivery Status                                   │
└─────────────────────────────────────────────────────────┘


[New Order After Completion]
         │
         ▼
┌─────────────────────┐
│ User Adds More      │
│ Items               │
└─────────────────────┘
         │
         ▼
┌─────────────────────┐
│ Detect: Previous    │
│ Order Completed     │
└─────────────────────┘
         │
         ▼
┌─────────────────────┐
│ Start New Order     │
│ - Keep Customer     │
│   Details (cached)  │
│ - Clear Items       │
└─────────────────────┘
```

---

## Conversation State Machine

```
┌──────────────────────────────────────────────────────────────────┐
│                    CONVERSATION STATE DIAGRAM                     │
└──────────────────────────────────────────────────────────────────┘

      ┌─────────┐
      │  NONE   │ ◄─────────────────────────────────┐
      └────┬────┘                                   │
           │                                        │
           │ User starts order                      │
           ▼                                        │
    ┌──────────────┐                                │
    │  COLLECTING  │◄──────────┐                    │
    └──────┬───────┘           │                    │
           │                   │                    │
           │ All info          │ Add more items     │
           │ collected         │                    │
           ▼                   │                    │
┌──────────────────────┐       │                    │
│ PENDING_CONFIRMATION │───────┘                    │
└──────────┬───────────┘                            │
           │                                        │
           │ User confirms                          │ Cancel
           ▼                                        │
    ┌──────────────┐                                │
    │  CONFIRMED   │                                │
    └──────┬───────┘                                │
           │                                        │
           │ Order created                          │
           │ in database                            │
           ▼                                        │
    ┌──────────────┐                                │
    │  COMPLETED   │────────────────────────────────┘
    └──────────────┘     (New order starts fresh)
```

---

## Database Schema Updates

### New Fields in `Order` Model

```prisma
model Order {
  // ... existing fields ...
  
  customerImages  String?   @db.LongText  // JSON array of image URLs
  channelType     String?                 // WHATSAPP, FACEBOOK, WEB
  userIdentifier  String?                 // Phone or sender ID
  confirmedAt     DateTime?               // When customer confirmed
  completedAt     DateTime?               // When marked complete
  
  @@index([userIdentifier])
}
```

### New `ConversationState` Model

```prisma
model ConversationState {
  id                   String       @id @default(uuid())
  conversationId       String       @unique
  companyId            String
  userIdentifier       String
  channelType          String
  
  // Order state
  orderStatus          String       @default("NONE")
  orderItems           String?      @db.LongText
  orderImages          String?      @db.LongText
  pendingConfirmation  Boolean      @default(false)
  
  // Cached customer details (reused across orders)
  cachedCustomerName   String?
  cachedCustomerPhone  String?
  cachedCustomerEmail  String?
  cachedCustomerAddress String?     @db.Text
  
  activeOrderId        String?
  lastInteraction      DateTime     @default(now())
  
  @@index([companyId])
  @@index([userIdentifier])
  @@index([channelType])
}
```

### New `MessageDeliveryLog` Model

```prisma
model MessageDeliveryLog {
  id              String   @id @default(uuid())
  companyId       String
  conversationId  String?
  channelType     String
  recipientId     String
  messageContent  String   @db.Text
  messageType     String   @default("TEXT")
  status          String   @default("PENDING")
  retryCount      Int      @default(0)
  maxRetries      Int      @default(3)
  lastRetryAt     DateTime?
  errorMessage    String?  @db.Text
  deliveredAt     DateTime?
  
  @@index([companyId])
  @@index([status])
}
```

### Updated `SmsLog` Model

```prisma
model SmsLog {
  // ... existing fields ...
  
  retryCount    Int       @default(0)
  lastRetryAt   DateTime?
  errorMessage  String?   @db.Text
  
  @@index([status])
}
```

---

## API Endpoints

### Order Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/v1/orders` | List all orders (with customer images) |
| GET | `/api/v1/orders/:id` | Get order details (with customer images) |
| PUT | `/api/v1/orders/:id/status` | Update order status (with notification) |
| POST | `/api/v1/orders` | Create order manually |
| DELETE | `/api/v1/orders/:id` | Delete order |
| POST | `/api/v1/orders/delete-batch` | Delete multiple orders |
| POST | `/api/v1/orders/import` | Import orders from CSV/Excel |

### Webhook Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/v1/channels/facebook/webhook` | Facebook Messenger webhook |
| GET | `/api/v1/channels/facebook/webhook` | Facebook webhook verification |

---

## New Services

### 1. ConversationStateManager (`conversationState.service.js`)

**Key Methods:**

```javascript
// Get or create conversation state
await conversationStateManager.getOrCreateState(companyId, conversationId, userIdentifier, channelType)

// Check for incomplete orders
await conversationStateManager.hasIncompleteOrder(companyId, userIdentifier, channelType)

// Add image to order
await conversationStateManager.addImageToOrder(stateId, imageUrl, imageType)

// Update customer details (cached for reuse)
await conversationStateManager.updateCustomerDetails(stateId, { name, phone, address })

// Get cached customer details
await conversationStateManager.getCachedCustomerDetails(companyId, userIdentifier)

// Order flow state changes
await conversationStateManager.setPendingConfirmation(stateId)
await conversationStateManager.confirmOrder(stateId)
await conversationStateManager.completeOrder(stateId, orderId)
await conversationStateManager.startNewOrder(stateId)
await conversationStateManager.cancelOrder(stateId)

// Detect user choice for incomplete order
conversationStateManager.detectOrderChoice(message) // Returns: 'continue' | 'new' | null
```

### 2. MessageDeliveryService (`messageDelivery.service.js`)

**Key Methods:**

```javascript
// Send message with automatic retry
await messageDeliveryService.sendWithRetry({
  companyId,
  conversationId,
  channelType,
  recipientId,
  messageContent,
  messageType,
  sendFunction, // Actual send function
  metadata
})

// Log delivery without retry
await messageDeliveryService.logDelivery({
  companyId,
  conversationId,
  channelType,
  recipientId,
  messageContent,
  status,
  errorMessage
})

// Get delivery stats
await messageDeliveryService.getDeliveryStats(companyId, days)

// Get failed deliveries for manual retry
await messageDeliveryService.getFailedDeliveries(companyId, limit)
```

---

## SMS/OTP Service Improvements

### Retry Configuration

```javascript
this.maxRetries = 3;
this.retryDelays = [1000, 3000, 5000]; // 1s, 3s, 5s
```

### Retryable Errors

- Server temporarily unavailable (code 1906)
- Connection error (code 1909)
- Network timeouts
- ECONNRESET, ECONNREFUSED

### Fallback Flow

1. Try OTP API first
2. If OTP API fails → Fallback to regular SMS API
3. Both methods use retry logic

---

## Image Handling Flow

```
┌─────────────────────────────────────────────────────────────────┐
│                    IMAGE HANDLING FLOW                           │
└─────────────────────────────────────────────────────────────────┘

[Customer Sends Image in Chat]
           │
           ▼
┌─────────────────────┐
│ Download Image      │
│ (WhatsApp/Facebook) │
└─────────────────────┘
           │
           ▼
┌─────────────────────┐
│ Convert to Base64   │
│ or Store URL        │
└─────────────────────┘
           │
           ▼
┌─────────────────────┐
│ Store in            │
│ Conversation State  │
│ (orderImages)       │
└─────────────────────┘
           │
           ▼
[When Order is Confirmed]
           │
           ▼
┌─────────────────────┐
│ Collect All Images: │
│ - From state        │
│ - From messages     │
│ - Current message   │
└─────────────────────┘
           │
           ▼
┌─────────────────────┐
│ Store in Order      │
│ (customerImages)    │
└─────────────────────┘
           │
           ▼
┌─────────────────────┐
│ Display in Admin    │
│ Orders Page         │
└─────────────────────┘
```

---

## Order Status Flow

```
PENDING → PROCESSING → SHIPPED → DELIVERED
    ↓         ↓          ↓          
CANCELLED ◄───┴──────────┴──────────┘
    ↓
REFUNDED
```

### Status Notification

When order status changes:
1. System generates status message (custom or default)
2. Sends via original channel (WhatsApp/Facebook)
3. Uses message delivery service with retry
4. Falls back to other channel if primary fails

---

## Customer Details Caching

```
┌─────────────────────────────────────────────────────────────────┐
│               CUSTOMER DETAILS CACHING                           │
└─────────────────────────────────────────────────────────────────┘

[First Order]
     │
     ▼
┌─────────────────────┐
│ Customer provides:  │
│ - Name              │
│ - Phone             │
│ - Address           │
└─────────────────────┘
     │
     ▼
┌─────────────────────┐
│ Details saved to    │
│ ConversationState   │
│ (cached*)           │
└─────────────────────┘
     │
     │
[Second Order - Same User]
     │
     ▼
┌─────────────────────┐
│ System auto-fills:  │
│ - Name (cached)     │
│ - Phone (cached)    │
│ - Address (cached)  │
└─────────────────────┘
     │
     ▼
┌─────────────────────┐
│ Customer can update │
│ any detail if       │
│ needed              │
└─────────────────────┘
```

---

## Error Handling

### Message Delivery Errors

| Error Type | Action |
|------------|--------|
| Network Timeout | Retry (up to 3 times) |
| Rate Limited | Wait and retry |
| Invalid Token | Mark channel disconnected |
| Blocked User | Log and skip |
| Unknown Error | Log and fail |

### Order Creation Errors

| Error | Response |
|-------|----------|
| Missing phone | Ask customer for phone |
| Missing items | Ask customer what they want |
| AI extraction failed | Try again or ask for details |
| Database error | Log error, notify admin |

---

## Frontend Changes

### Orders Page Updates

1. **Customer Images Gallery**
   - Grid display of customer images
   - Click to view full size
   - Shows image count badge

2. **Channel Type Badge**
   - Shows WhatsApp/Facebook/Web badge
   - Shows user identifier

3. **Confirmation Status**
   - Shows if order was confirmed by customer
   - Timestamp of confirmation

### Order Interface Updated

```typescript
interface Order {
  // ... existing fields ...
  customerImages?: string | null;
  _customerImages?: any[];
  channelType?: string | null;
  userIdentifier?: string | null;
  confirmedAt?: string | null;
  completedAt?: string | null;
}
```

---

## Testing Checklist

- [ ] WhatsApp message delivery and retry
- [ ] Facebook message delivery and retry
- [ ] SMS/OTP delivery with retry
- [ ] Image upload and storage
- [ ] Incomplete order detection
- [ ] Order confirmation flow
- [ ] Customer details caching
- [ ] New order after completion
- [ ] Order status notifications
- [ ] Admin orders page with images

---

## Files Modified

### Backend

1. `prisma/schema.prisma` - Database schema
2. `src/services/conversationState.service.js` - **NEW**
3. `src/services/messageDelivery.service.js` - **NEW**
4. `src/services/sms.service.js` - Added retry logic
5. `src/services/whatsapp.service.js` - Image handling, state management
6. `src/services/facebook.service.js` - Image handling, state management
7. `src/services/ai.service.js` - Order flow logic
8. `src/routes/order.routes.js` - Customer images in API

### Frontend

1. `app/dashboard/orders/page.tsx` - Customer images display, channel badges

---

## Pseudocode: Complete Order Flow

```python
def handle_incoming_message(company_id, user_id, channel_type, message, attachments):
    # 1. Get or create conversation
    conversation = get_or_create_conversation(company_id, user_id, channel_type)
    
    # 2. Get or create conversation state
    state = get_or_create_state(company_id, conversation.id, user_id, channel_type)
    
    # 3. Process attachments (images)
    images = []
    if attachments:
        for attachment in attachments:
            if attachment.type == 'image':
                image_url = download_and_store(attachment)
                images.append(image_url)
        
        # Store images in state if in order flow
        if state.order_status in ['COLLECTING', 'PENDING_CONFIRMATION']:
            for img in images:
                add_image_to_order(state.id, img)
    
    # 4. Check for incomplete order
    if state.order_status == 'NONE':
        incomplete = check_incomplete_order(company_id, user_id, channel_type)
        if incomplete:
            choice = detect_order_choice(message)
            if choice == 'continue':
                pass  # Keep existing state
            elif choice == 'new':
                start_new_order(state.id)
            else:
                # Ask user what to do
                send_message_with_retry(
                    user_id,
                    "🛒 لديك طلب سابق. اكتب 'متابعة' أو 'جديد'"
                )
                return
    
    # 5. Generate AI response
    response = ai_service.generate_response(
        company_id=company_id,
        conversation_id=conversation.id,
        message=message,
        channel_type=channel_type,
        state=state,
        images=images
    )
    
    # 6. Check if order was completed
    if response.order_created:
        # Update state
        complete_order(state.id, response.order_id)
        
        # Store images in order
        all_images = collect_all_images(state, images)
        if all_images:
            update_order_images(response.order_id, all_images)
    
    # 7. Send response with delivery tracking
    send_message_with_retry(
        company_id=company_id,
        conversation_id=conversation.id,
        recipient_id=user_id,
        message=response.message,
        max_retries=3
    )
```

---

## Production Deployment

1. Run `npx prisma db push` to apply schema changes
2. Restart backend service
3. Verify message delivery logs
4. Test order creation flow
5. Verify images appear in admin panel









