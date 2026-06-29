/**
 * ===========================================
 * Paymob Payment Integration Service
 * ===========================================
 * Handles payment processing via Paymob gateway
 */

import axios from 'axios';
import crypto from 'crypto';
import { prisma } from '../config/database.js';
import { logger } from '../config/logger.js';

class PaymobService {
  constructor(companyId = null) {
    this.companyId = companyId;
    this.baseUrl = 'https://accept.paymob.com';
    this.config = null;
  }

  /**
   * Initialize service with company configuration
   */
  async init(companyId) {
    this.companyId = companyId;
    this.config = await prisma.paymobPaymentConfig.findUnique({
      where: { companyId },
    });

    if (!this.config || !this.config.isActive) {
      throw new Error('Paymob is not configured or active for this company');
    }

    return this;
  }

  /**
   * Create payment intention
   */
  async createIntention(data) {
    if (!this.config) {
      throw new Error('Service not initialized. Call init() first.');
    }

    const {
      amount,
      currency = 'EGP',
      payment_methods = ['card'],
      items = [],
      billing_data = {},
      extras = {},
      expiration,
      special_reference,
      notification_url,
      redirection_url,
    } = data;

    // PayMob Intention API: Try API Key auth flow first (associates with correct Integration IDs)
    // Fallback to Secret Key if API Key not available
    const apiKey = this.config.apiKey?.trim();
    const secretKey = this.config.secretKey?.trim();
    if (!apiKey && !secretKey) {
      throw new Error('Paymob API Key or Secret Key is required for intention API');
    }

    // Minimum required billing_data (PayMob breaks if fields are missing)
    const billing = {
      first_name: (billing_data.first_name ?? 'NA').toString().substring(0, 50),
      last_name: (billing_data.last_name ?? 'NA').toString().substring(0, 50),
      email: (billing_data.email ?? 'na@na.na').toString().substring(0, 100),
      phone_number: (billing_data.phone_number ?? 'NA').toString().substring(0, 20),
      apartment: (billing_data.apartment ?? 'NA').toString().substring(0, 50),
      floor: (billing_data.floor ?? 'NA').toString().substring(0, 50),
      street: (billing_data.street ?? 'NA').toString().substring(0, 200),
      building: (billing_data.building ?? 'NA').toString().substring(0, 50),
      city: (billing_data.city ?? 'NA').toString().substring(0, 50),
      country: (billing_data.country ?? 'EG').toString().substring(0, 10),
      state: (billing_data.state ?? 'NA').toString().substring(0, 50),
    };

    // Items: PayMob requires name, amount, description, quantity
    const normalizedItems = Array.isArray(items) && items.length > 0
      ? items.map((item) => ({
          name: (item.name ?? 'Item').toString().substring(0, 100),
          amount: Math.round(Number(item.amount) || 0),
          description: (item.description ?? item.name ?? '').toString().substring(0, 500),
          quantity: Math.max(1, Math.round(Number(item.quantity) || 1)),
        }))
      : [];

    const payload = {
      amount: Math.round(Number(amount) || 0),
      currency,
      payment_methods,
      items: normalizedItems,
      billing_data: billing,
      notification_url: notification_url || this.getNotificationUrl(),
      redirection_url: redirection_url || this.getRedirectionUrl(),
    };
    if (extras && Object.keys(extras).length > 0) payload.extras = extras;
    if (expiration) payload.expiration = expiration;
    if (special_reference) payload.special_reference = special_reference;

    if (!this.validateIntentionPayload(payload)) {
      throw new Error('Invalid Paymob intention payload: billing_data and items must be valid');
    }

    try {
      logger.info('Creating Paymob intention:', {
        companyId: this.companyId,
        amount: payload.amount,
        currency: payload.currency,
        payment_methods: payload.payment_methods,
        itemsCount: payload.items.length,
        notificationUrl: payload.notification_url,
        redirectionUrl: payload.redirection_url,
      });
      if (process.env.NODE_ENV !== 'production') {
        console.log('=== Paymob Request Payload ===');
        console.log('URL:', `${this.baseUrl}/v1/intention/`);
        console.log('Payload:', JSON.stringify({ ...payload, billing_data: { ...payload.billing_data, email: payload.billing_data.email ? '***' : undefined } }, null, 2));
        console.log('=============================');
      }

      // Get auth token: API Key flow associates request with correct Integration IDs
      let authToken;
      if (apiKey) {
        try {
          const authRes = await axios.post(
            `${this.baseUrl}/auth/tokens`,
            { api_key: apiKey },
            { headers: { 'Content-Type': 'application/json' } }
          );
          authToken = authRes.data?.token;
        } catch (authErr) {
          const authData = authErr.response?.data;
          logger.warn('Paymob auth/tokens failed, falling back to Secret Key', {
            err: authErr.message,
            status: authErr.response?.status,
            detail: typeof authData?.detail === 'string' ? authData.detail : authData?.message || JSON.stringify(authData),
          });
        }
      }
      if (!authToken) {
        authToken = secretKey;
      }
      if (!authToken) {
        throw new Error('Could not obtain Paymob auth token (API Key or Secret Key required)');
      }

      const response = await axios.post(
        `${this.baseUrl}/v1/intention/`,
        payload,
        {
          headers: {
            Authorization: `Token ${authToken}`,
            'Content-Type': 'application/json',
          },
        }
      );

      logger.info('Paymob intention created successfully', {
        companyId: this.companyId,
        intentionId: response.data.id,
      });

      return response.data;
    } catch (error) {
      const data = error.response?.data; // define first so it can be used below
      // Log detailed error information (requestData from payload, response from data)
      const errorDetails = {
        companyId: this.companyId,
        error: error.message,
        status: error.response?.status,
        statusText: error.response?.statusText,
        responseData: data,
        requestData: {
          amount: payload.amount,
          currency: payload.currency,
          payment_methods: payload.payment_methods,
          itemsCount: payload.items?.length ?? 0,
          hasBillingData: !!(payload.billing_data && Object.keys(payload.billing_data).length > 0),
          hasCustomer: !!(payload.customer && Object.keys(payload.customer).length > 0),
        },
      };
      
      logger.error('Error creating Paymob intention:', JSON.stringify(errorDetails, null, 2));
      if (process.env.NODE_ENV !== 'production') {
        console.error('=== Paymob API Error Details ===');
        console.error('Error Message:', error.message);
        console.error('Status:', error.response?.status);
        console.error('Response Data:', JSON.stringify(data, null, 2));
        console.error('================================');
      }
      // Extract more detailed error message (PayMob may return detail as string or array)
      let errorMessage = 'Failed to create payment intention';
      if (data) {
        if (data.message) {
          errorMessage = data.message;
        } else if (data.detail) {
          errorMessage = Array.isArray(data.detail)
            ? data.detail.map((d) => (typeof d === 'object' && d?.msg ? d.msg : String(d))).join('; ')
            : String(data.detail);
        } else if (typeof data === 'string') {
          errorMessage = data;
        } else if (data.error) {
          errorMessage = data.error;
        }
      } else if (error.message) {
        errorMessage = error.message;
      }
      const friendlyError = new Error(errorMessage);
      friendlyError.response = error.response;
      friendlyError.status = error.response?.status;
      friendlyError.paymobData = data ? { ...data } : null; // full PayMob response for debugging
      throw friendlyError;
    }
  }

  /**
   * Get checkout URL (Unified Checkout redirect)
   */
  getCheckoutUrl(clientSecret) {
    return `https://accept.paymob.com/unifiedcheckout/?publicKey=${this.config.publicKey}&clientSecret=${clientSecret}`;
  }

  /**
   * Get iframe URL for embedded payment (Accept API iframe flow)
   * @param {string} paymentKey - from createPaymentKeyForIframe
   */
  getIframeUrl(paymentKey) {
    const iframeId = this.config.iframeId?.trim();
    if (!iframeId) return null;
    return `${this.baseUrl}/api/acceptance/iframes/${iframeId}?payment_token=${encodeURIComponent(paymentKey)}`;
  }

  /**
   * Create payment key for iframe (Accept API: auth → ecommerce/orders → payment_keys)
   * Use when iframeId is configured; returns payment_key and iframe_url.
   */
  async createPaymentKeyForIframe(data) {
    if (!this.config) {
      throw new Error('Service not initialized. Call init() first.');
    }
    const apiKey = this.config.apiKey?.trim();
    const iframeId = this.config.iframeId?.trim();
    const integrationIdStr = this.config.integrationId != null ? String(this.config.integrationId).trim() : '';
    const integrationIdNum = parseInt(integrationIdStr, 10);
    if (!apiKey || !iframeId || !integrationIdStr || Number.isNaN(integrationIdNum) || integrationIdNum <= 0) {
      throw new Error('Paymob iframe flow requires apiKey, iframeId, and integrationId');
    }

    const {
      amount_cents,
      billing_data = {},
      merchant_order_id,
      notification_url,
      redirection_url,
    } = data;

    const billing = {
      first_name: (billing_data.first_name ?? 'NA').toString().substring(0, 50),
      last_name: (billing_data.last_name ?? 'NA').toString().substring(0, 50),
      email: (billing_data.email ?? 'na@na.na').toString().substring(0, 100),
      phone_number: (billing_data.phone_number ?? 'NA').toString().substring(0, 20),
      apartment: (billing_data.apartment ?? 'NA').toString().substring(0, 50),
      floor: (billing_data.floor ?? 'NA').toString().substring(0, 50),
      street: (billing_data.street ?? 'NA').toString().substring(0, 200),
      building: (billing_data.building ?? 'NA').toString().substring(0, 50),
      city: (billing_data.city ?? 'NA').toString().substring(0, 50),
      country: (billing_data.country ?? 'EG').toString().substring(0, 10),
      state: (billing_data.state ?? 'NA').toString().substring(0, 50),
    };

    const apiBase = `${this.baseUrl}/api`;

    // 1. Auth token
    const authRes = await axios.post(
      `${apiBase}/auth/tokens`,
      { api_key: apiKey },
      { headers: { 'Content-Type': 'application/json' } }
    );
    const token = authRes.data?.token;
    const merchantId = authRes.data?.profile?.id ?? authRes.data?.merchant_id;
    if (!token) {
      throw new Error('Paymob auth/tokens did not return a token');
    }

    // 2. Register order
    const orderPayload = {
      delivery_needed: false,
      amount_cents: Number(amount_cents) || 0,
      currency: 'EGP',
      items: [],
      shipping_data: billing,
    };
    if (merchantId) orderPayload.merchant_id = merchantId;
    if (merchant_order_id) orderPayload.merchant_order_id = merchant_order_id;

    const orderRes = await axios.post(
      `${apiBase}/ecommerce/orders`,
      orderPayload,
      { headers: { 'Content-Type': 'application/json' }, params: { token } }
    );
    const orderId = orderRes.data?.id;
    if (!orderId) {
      throw new Error('Paymob ecommerce/orders did not return order id');
    }

    // 3. Payment key
    const keyRes = await axios.post(
      `${apiBase}/acceptance/payment_keys`,
      {
        amount_cents: Number(amount_cents) || 0,
        currency: 'EGP',
        card_integration_id: integrationIdNum,
        order_id: orderId,
        billing_data: billing,
      },
      { headers: { 'Content-Type': 'application/json' }, params: { token } }
    );
    const paymentKey = keyRes.data?.token;
    if (!paymentKey) {
      throw new Error('Paymob payment_keys did not return a token');
    }

    const iframeUrl = this.getIframeUrl(paymentKey);
    logger.info('Paymob iframe payment key created', { companyId: this.companyId, orderId, iframeId });

    return {
      payment_key: paymentKey,
      iframe_url: iframeUrl,
      order_id: orderId,
    };
  }

  /**
   * Get notification URL (webhook)
   * @param {string} orderId - Order ID for the notification URL
   */
  getNotificationUrl(orderId = null) {
    const backendUrl = process.env.BACKEND_URL || 'https://workflow.anmka.com/chatbot-api';
    let url = `${backendUrl}/api/v1/paymob/webhook/transaction-processed/${this.companyId}`;
    if (orderId) {
      url += `?orderId=${orderId}`;
    }
    return url;
  }

  /**
   * Get redirection URL
   * @param {string} orderId - Order ID for the redirect URL
   */
  getRedirectionUrl(orderId = null) {
    const frontendUrl = process.env.FRONTEND_URL || 'https://workflow.anmka.com';
    const backendUrl = process.env.BACKEND_URL || 'https://workflow.anmka.com/chatbot-api';
    // Paymob redirects to our backend endpoint which then redirects to frontend
    let url = `${backendUrl}/api/v1/paymob/webhook/transaction-response/${this.companyId}`;
    if (orderId) {
      url += `?orderId=${orderId}`;
    }
    return url;
  }

  /**
   * PayMob official key order for HMAC (not alphabetical)
   * @see https://docs.paymob.com
   */
  static PAYMOB_HMAC_ORDER = [
    'amount_cents',
    'created_at',
    'currency',
    'error_occured',
    'has_parent_transaction',
    'id',
    'integration_id',
    'is_3d_secure',
    'is_auth',
    'is_capture',
    'is_refunded',
    'is_standalone_payment',
    'is_voided',
    'order.id',
    'owner',
    'pending',
    'source_data.pan',
    'source_data.sub_type',
    'source_data.type',
    'success',
  ];

  /**
   * Verify HMAC signature using PayMob official key order
   */
  verifyHMAC(data, receivedHMAC, secretKey) {
    try {
      const orderedParts = [];
      for (const key of PaymobService.PAYMOB_HMAC_ORDER) {
        if (Object.prototype.hasOwnProperty.call(data, key) && data[key] !== undefined && data[key] !== '') {
          orderedParts.push(`${key}=${data[key]}`);
        }
      }
      // Include any extra keys not in the list (e.g. nested as dot-notation) in sorted order for compatibility
      const knownKeys = new Set(PaymobService.PAYMOB_HMAC_ORDER);
      const extraKeys = Object.keys(data).filter((k) => !knownKeys.has(k)).sort();
      for (const key of extraKeys) {
        if (data[key] !== undefined && data[key] !== '') {
          orderedParts.push(`${key}=${data[key]}`);
        }
      }
      const orderedData = orderedParts.join('&');
      const calculatedHMAC = crypto
        .createHmac('sha512', secretKey)
        .update(orderedData)
        .digest('hex');
      return calculatedHMAC === receivedHMAC;
    } catch (error) {
      logger.error('Error verifying HMAC:', error);
      return false;
    }
  }

  /**
   * Process webhook callback
   */
  async processWebhook(webhookData, hmac = null) {
    try {
      // Verify HMAC if provided
      if (hmac && this.config?.secretKey) {
        const isValid = this.verifyHMAC(webhookData, hmac, this.config.secretKey);
        if (!isValid) {
          logger.warn('Invalid HMAC signature for Paymob webhook', {
            companyId: this.companyId,
          });
          return { success: false, message: 'Invalid HMAC signature' };
        }
      }

      // Extract transaction data
      const {
        obj: transactionType,
        id: transactionId,
        amount_cents: amountCents,
        currency,
        success,
        pending,
        order: orderData,
        merchant_order_id: merchantOrderId,
        created_at: createdAt,
      } = webhookData;

      // Process based on transaction type
      if (transactionType === 'transaction') {
        return await this.processTransactionWebhook({
          transactionId,
          amountCents,
          currency,
          success,
          pending,
          orderData,
          merchantOrderId,
          createdAt,
          webhookData,
        });
      }

      logger.info('Paymob webhook processed', {
        companyId: this.companyId,
        transactionType,
        transactionId,
      });

      return { success: true };
    } catch (error) {
      logger.error('Error processing Paymob webhook:', {
        companyId: this.companyId,
        error: error.message,
        stack: error.stack,
      });
      return { success: false, message: error.message };
    }
  }

  /**
   * Process transaction webhook
   */
  async processTransactionWebhook(transactionData) {
    try {
      const {
        transactionId,
        amountCents,
        currency,
        success,
        pending,
        orderData,
        merchantOrderId,
        createdAt,
        webhookData,
      } = transactionData;

      // Find order by merchant_order_id (we send special_reference = orderNumber, PayMob echoes it as merchant_order_id)
      // metadata is JSON string in DB — do not use contains; use orderNumber only
      const order = merchantOrderId
        ? await prisma.order.findFirst({
            where: { companyId: this.companyId, orderNumber: merchantOrderId },
          })
        : null;

      if (order) {
        // Update order status
        const status = success && !pending ? 'PAID' : pending ? 'PENDING' : 'FAILED';
        
        await prisma.order.update({
          where: { id: order.id },
          data: {
            status,
            metadata: JSON.stringify({
              ...JSON.parse(order.metadata || '{}'),
              paymobTransactionId: transactionId,
              paymobWebhookData: webhookData,
              paymentProcessedAt: new Date().toISOString(),
            }),
          },
        });

        logger.info('Order updated from Paymob webhook', {
          companyId: this.companyId,
          orderId: order.id,
          transactionId,
          status,
        });
      }

      return { success: true, orderId: order?.id };
    } catch (error) {
      logger.error('Error processing transaction webhook:', error);
      return { success: false, message: error.message };
    }
  }

  /**
   * Retrieve transaction by ID (PayMob v1: use API Key directly, no auth/tokens)
   */
  async getTransaction(transactionId) {
    if (!this.config) {
      throw new Error('Service not initialized. Call init() first.');
    }
    const token = this.config.apiKey || this.config.secretKey;
    if (!token) {
      throw new Error('Paymob API Key is required');
    }
    try {
      const response = await axios.get(
        `${this.baseUrl}/v1/transaction/${transactionId}`,
        {
          headers: {
            Authorization: `Token ${token}`,
            'Content-Type': 'application/json',
          },
        }
      );
      return response.data;
    } catch (error) {
      logger.error('Error retrieving Paymob transaction:', error);
      throw error;
    }
  }

  /**
   * Validate intention payload before sending (billing_data and items required)
   */
  validateIntentionPayload(payload) {
    if (!payload || typeof payload.amount !== 'number' || payload.amount < 0) return false;
    const b = payload.billing_data;
    if (!b || typeof b !== 'object') return false;
    const required = ['first_name', 'last_name', 'email', 'phone_number', 'apartment', 'floor', 'street', 'building', 'city', 'country', 'state'];
    for (const key of required) {
      if (b[key] === undefined || b[key] === null || String(b[key]).trim() === '') return false;
    }
    if (!Array.isArray(payload.items)) return false;
    for (const item of payload.items) {
      if (item.name === undefined || item.name === null || Number(item.amount) < 0) return false;
    }
    return true;
  }
}

// Export singleton instance
export const paymobService = new PaymobService();
export { PaymobService };

