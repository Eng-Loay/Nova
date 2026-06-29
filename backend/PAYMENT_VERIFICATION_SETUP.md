# Payment Verification & Subscription Activation Setup

This document explains the complete payment verification and subscription activation system.

## Overview

The system automatically verifies payments and activates subscriptions through multiple mechanisms:

1. **Webhook Handler** - Receives payment notifications from Fawaterak
2. **Redirect Verification** - Verifies payment when user returns from payment gateway
3. **Cron Job** - Periodically checks pending invoices and verifies payments

## Components

### 1. Webhook Endpoint

**URL:** `POST /api/v1/subscriptions/webhook/fawaterak`

- Publicly accessible (no authentication required)
- Receives payment status updates from Fawaterak
- Processes payment immediately and activates subscription
- Responds within 5 seconds to prevent Fawaterak retries

**Configuration:**
- Set webhook URL in Fawaterak dashboard: `https://workflow.anmka.com/chatbot-api/api/v1/subscriptions/webhook/fawaterak`

### 2. Payment Verification Endpoint

**URL:** `GET /api/v1/subscriptions/payment/verify/:invoiceId`

- Called when user returns from payment gateway
- Supports multiple invoice lookup methods:
  - Internal invoice ID (from URL param)
  - Fawaterak invoice ID (from query param `invoice_id` or `fawaterak_id`)
  - Invoice number
  - Most recent pending invoice (fallback)

**Query Parameters:**
- `invoice_id` - Fawaterak invoice ID
- `fawaterak_id` - Alternative Fawaterak invoice ID
- `payment_status` - Payment status from redirect
- `status` - Status from redirect

**Flow:**
1. Finds invoice using multiple lookup methods
2. Verifies payment status with Fawaterak API (if Fawaterak ID available)
3. Updates invoice status to PAID
4. Activates subscription (prevents double-activation)
5. Sends email and SMS notifications

### 3. Cron Job Script

**File:** `scripts/verify-pending-payments.js`

Automatically verifies pending invoices that:
- Have a Fawaterak payment ID
- Are at least 2 minutes old (gives webhook time to process)
- Are still marked as PENDING

**Features:**
- Checks up to 50 invoices per run
- Verifies with Fawaterak API
- Updates invoice status
- Activates subscriptions
- Prevents double-activation
- Comprehensive logging

## Setup Instructions

### 1. Configure Environment Variables

Ensure these are set in your `.env` file:

```env
FAWATERAK_API_KEY=your_api_key
FAWATERAK_VENDOR_KEY=your_vendor_key
FAWATERAK_ENV=live  # or 'staging'
FRONTEND_URL=https://workflow.anmka.com
BACKEND_URL=https://workflow.anmka.com/chatbot-api

# Email configuration (for payment confirmations)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=your_email@gmail.com
SMTP_PASS=your_password
SMTP_FROM=Anmka AI <your_email@gmail.com>
```

### 2. Set Up Cron Job

Add to your crontab to run every 5 minutes:

```bash
# Edit crontab
crontab -e

# Add this line (adjust path as needed)
*/5 * * * * cd /home/adminanmkavps/web/workflow.anmka.com/public_html/saas-chatbot/backend && node scripts/verify-pending-payments.js >> logs/payment-verification.log 2>&1
```

Or create a systemd timer (recommended for production):

**File:** `/etc/systemd/system/payment-verification.service`
```ini
[Unit]
Description=Payment Verification Service
After=network.target

[Service]
Type=oneshot
User=your_user
WorkingDirectory=/home/adminanmkavps/web/workflow.anmka.com/public_html/saas-chatbot/backend
Environment=NODE_ENV=production
ExecStart=/usr/bin/node scripts/verify-pending-payments.js
StandardOutput=append:/home/adminanmkavps/web/workflow.anmka.com/public_html/saas-chatbot/backend/logs/payment-verification.log
StandardError=append:/home/adminanmkavps/web/workflow.anmka.com/public_html/saas-chatbot/backend/logs/payment-verification.log
```

**File:** `/etc/systemd/system/payment-verification.timer`
```ini
[Unit]
Description=Payment Verification Timer
Requires=payment-verification.service

[Timer]
OnCalendar=*:0/5
Persistent=true

[Install]
WantedBy=timers.target
```

Enable and start:
```bash
sudo systemctl enable payment-verification.timer
sudo systemctl start payment-verification.timer
```

### 3. Configure Fawaterak Webhook

1. Log in to Fawaterak dashboard
2. Go to Settings > Webhooks
3. Add webhook URL: `https://workflow.anmka.com/chatbot-api/api/v1/subscriptions/webhook/fawaterak`
4. Select events: Payment Success, Payment Failed
5. Save

### 4. Test the System

**Test Webhook:**
```bash
curl -X POST https://workflow.anmka.com/chatbot-api/api/v1/subscriptions/webhook/fawaterak \
  -H "Content-Type: application/json" \
  -d '{
    "invoice_id": "12345",
    "payment_status": "paid",
    "payLoad": {
      "invoiceId": "your-internal-invoice-id",
      "companyId": "your-company-id"
    }
  }'
```

**Test Verification Endpoint:**
```bash
curl -X GET "https://workflow.anmka.com/chatbot-api/api/v1/subscriptions/payment/verify/your-invoice-id?invoice_id=12345&payment_status=paid" \
  -H "Authorization: Bearer your-token"
```

**Test Cron Job:**
```bash
cd /path/to/backend
node scripts/verify-pending-payments.js
```

## Payment Flow

### Successful Payment Flow

1. **User initiates payment:**
   - Frontend calls `/api/v1/subscriptions/payment/create`
   - Backend creates invoice and gets payment URL from Fawaterak
   - User redirected to Fawaterak payment page

2. **User completes payment:**
   - Fawaterak processes payment
   - Fawaterak sends webhook to our backend (async)
   - Fawaterak redirects user to success URL with parameters

3. **Payment verification (multiple paths):**
   
   **Path A - Webhook (fastest):**
   - Webhook receives payment notification
   - Invoice updated to PAID
   - Subscription activated
   - Email/SMS sent

   **Path B - Redirect verification:**
   - User returns to success URL
   - Frontend calls `/api/v1/subscriptions/payment/verify/:invoiceId`
   - Backend verifies with Fawaterak API
   - Invoice updated to PAID
   - Subscription activated (if not already)
   - Email/SMS sent

   **Path C - Cron job (backup):**
   - Cron job runs every 5 minutes
   - Checks pending invoices older than 2 minutes
   - Verifies with Fawaterak API
   - Updates invoice and activates subscription

### Double-Activation Prevention

The system prevents double-activation through:

1. **Database checks:** Always checks for existing active subscription before creating new one
2. **Transaction locks:** Uses database transactions to prevent race conditions
3. **Status checks:** Verifies invoice status before processing
4. **Idempotency:** Webhook processing is idempotent (safe to retry)

## Monitoring

### Logs

Check logs for payment processing:

```bash
# Webhook logs
tail -f logs/app.log | grep "Fawaterak webhook"

# Cron job logs
tail -f logs/payment-verification.log

# All payment-related logs
tail -f logs/app.log | grep -i "payment\|invoice\|subscription"
```

### Database Queries

Check pending invoices:
```sql
SELECT id, invoiceNumber, amount, status, paymentId, createdAt 
FROM invoices 
WHERE status = 'PENDING' 
ORDER BY createdAt DESC;
```

Check active subscriptions:
```sql
SELECT s.id, s.status, s.startDate, s.endDate, c.name, p.name as plan_name
FROM subscriptions s
JOIN companies c ON s.companyId = c.id
JOIN subscription_plans p ON s.planId = p.id
WHERE s.status = 'ACTIVE'
ORDER BY s.createdAt DESC;
```

## Troubleshooting

### Payment not activating

1. **Check invoice status:**
   ```sql
   SELECT * FROM invoices WHERE id = 'invoice-id';
   ```

2. **Check webhook logs:**
   ```bash
   grep "invoice-id" logs/app.log
   ```

3. **Manually trigger verification:**
   ```bash
   node scripts/verify-pending-payments.js
   ```

4. **Check Fawaterak API:**
   - Verify API key is correct
   - Check if invoice exists in Fawaterak dashboard
   - Verify webhook URL is configured correctly

### Webhook not receiving data

1. **Test webhook endpoint:**
   ```bash
   curl -X GET https://workflow.anmka.com/chatbot-api/api/v1/subscriptions/webhook/fawaterak
   ```

2. **Check Fawaterak webhook configuration:**
   - Ensure URL is correct
   - Check webhook is enabled
   - Verify events are selected

3. **Check server logs:**
   ```bash
   tail -f logs/app.log | grep webhook
   ```

### Subscription not activating

1. **Check if invoice is PAID:**
   ```sql
   SELECT status FROM invoices WHERE id = 'invoice-id';
   ```

2. **Check for existing subscription:**
   ```sql
   SELECT * FROM subscriptions WHERE companyId = 'company-id' AND status = 'ACTIVE';
   ```

3. **Manually activate (admin only):**
   ```bash
   curl -X POST https://workflow.anmka.com/chatbot-api/api/v1/subscriptions/payment/confirm/invoice-id \
     -H "Authorization: Bearer admin-token"
   ```

## Security Considerations

1. **Webhook Security:**
   - Webhook endpoint is public (required by Fawaterak)
   - Validates payment status with Fawaterak API
   - Verifies invoice ownership before processing

2. **Payment Verification:**
   - Always verifies with Fawaterak API when possible
   - Never trusts redirect parameters alone
   - Validates company ownership

3. **Double-Activation Prevention:**
   - Database-level checks
   - Transaction locks
   - Idempotent operations

## API Endpoints Summary

| Endpoint | Method | Auth | Description |
|----------|--------|------|-------------|
| `/api/v1/subscriptions/webhook/fawaterak` | POST | None | Webhook receiver from Fawaterak |
| `/api/v1/subscriptions/payment/verify/:invoiceId` | GET | Required | Verify payment status |
| `/api/v1/subscriptions/payment/create` | POST | Required | Create payment invoice |
| `/api/v1/subscriptions/payment/confirm/:invoiceId` | POST | Admin | Manually confirm payment |

## Support

For issues or questions:
1. Check logs first
2. Review this documentation
3. Test with provided test commands
4. Contact development team with log excerpts

