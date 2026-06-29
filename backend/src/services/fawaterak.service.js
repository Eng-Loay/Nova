/**
 * ===========================================
 * Fawaterak Payment Integration Service (Per Company)
 * ===========================================
 * Handles payment processing via Fawaterak gateway for individual companies
 */

import crypto from 'crypto';
import axios from 'axios';
import { prisma } from '../config/database.js';
import { logger } from '../config/logger.js';

class FawaterakService {
  constructor(companyId = null) {
    this.companyId = companyId;
    this.config = null;
    this.baseUrl = null;
    this.domain = process.env.FRONTEND_URL || 'https://workflow.anmka.com';
    this.backendUrl = process.env.BACKEND_URL || 'https://workflow.anmka.com/chatbot-api';
  }

  /**
   * Initialize service with company configuration
   */
  async init(companyId) {
    this.companyId = companyId;
    this.config = await prisma.fawaterakPaymentConfig.findUnique({
      where: { companyId },
    });

    if (!this.config || !this.config.isActive) {
      throw new Error('Fawaterak is not configured or active for this company');
    }

    // Set base URL based on environment
    this.baseUrl = this.config.environment === 'live' 
      ? 'https://app.fawaterk.com/api/v2' 
      : 'https://staging.fawaterk.com/api/v2';

    return this;
  }

  /**
   * Generate HMAC SHA256 Hash Key for IFrame
   */
  generateHashKey() {
    const providerKey = this.config.providerKey || 'FAWATERAK.20134';
    const queryParam = `Domain=${this.domain}&ProviderKey=${providerKey}`;
    const hash = crypto.createHmac('sha256', this.config.vendorKey || '').update(queryParam).digest('hex');
    return hash;
  }

  /**
   * Create payment invoice via Fawaterak API
   */
  async createInvoice(options) {
    if (!this.config) {
      throw new Error('Service not initialized. Call init() first.');
    }

    const {
      amount,
      currency = 'EGP',
      customer,
      items = [],
      orderId,
      orderNumber,
    } = options;

    try {
      // Prepare payload for createInvoiceLink endpoint
      const createInvoiceLinkPayload = {
        payment_method_id: 2, // Card payment (Visa/Master)
        cartTotal: parseFloat(amount).toFixed(2),
        currency: currency,
        customer: {
          first_name: customer.firstName || customer.name?.split(' ')[0] || 'Customer',
          last_name: customer.lastName || customer.name?.split(' ').slice(1).join(' ') || 'User',
          email: customer.email || 'customer@example.com',
          phone: customer.phone?.replace(/^\+/, '') || '01000000000',
          address: customer.address || 'Egypt'
        },
        cartItems: items.map(item => ({
          name: item.name || 'Product',
          price: parseFloat(item.price || item.amount || 0).toFixed(2),
          quantity: String(item.quantity || 1)
        })),
        redirectionUrls: {
          successUrl: `${this.domain}/catalog/${this.companyId}/order-success?orderId=${orderId}&status=success&payment_status=paid`,
          failUrl: `${this.domain}/catalog/${this.companyId}/order-success?orderId=${orderId}&status=failed&payment_status=failed`,
          pendingUrl: `${this.domain}/catalog/${this.companyId}/order-success?orderId=${orderId}&status=pending&payment_status=pending`
        },
        // CRITICAL: Webhook URL MUST end with _json to receive data in JSON format
        // Note: We don't include orderId in URL because Fawaterak may not preserve query params
        // Instead, we'll find the order by fawaterakInvoiceId from webhook payload
        webhookUrl: `${this.backendUrl}/api/v1/orders/webhook/fawaterak_json/${this.companyId}`
      };

      logger.info('Creating Fawaterak invoice:', {
        companyId: this.companyId,
        amount,
        currency,
        orderNumber,
        itemsCount: items.length
      });

      const response = await axios.post(
        `${this.baseUrl}/createInvoiceLink`,
        createInvoiceLinkPayload,
        {
          headers: {
            'Authorization': `Bearer ${this.config.apiKey}`,
            'Content-Type': 'application/json'
          },
          timeout: 30000
        }
      );

      logger.info('Fawaterak createInvoiceLink response:', {
        status: response.data?.status,
        hasData: !!response.data?.data
      });

      // Extract payment URL from response
      if (response.data?.status === 'success' && response.data?.data) {
        const data = response.data.data;
        const paymentUrl = data.url;
        const fawaterakId = data.invoiceId;

        logger.info('Fawaterak payment URL created successfully:', {
          fawaterakId,
          hasPaymentUrl: !!paymentUrl
        });

        return {
          paymentUrl,
          fawaterakInvoiceId: fawaterakId,
          useIframe: !paymentUrl // Use iframe if no direct URL
        };
      }

      // Fallback to IFrame if no direct URL
      logger.info('No direct payment URL, falling back to IFrame');
      return {
        paymentUrl: null,
        useIframe: true,
        iframeConfig: this.getIframeConfig({
          amount,
          currency,
          customer,
          items,
          orderId,
          orderNumber
        })
      };
    } catch (error) {
      logger.error('Error creating Fawaterak invoice:', {
        companyId: this.companyId,
        error: error.message,
        status: error.response?.status,
        responseData: error.response?.data
      });

      const errorMessage = error.response?.data?.message || error.message || 'Failed to create payment invoice';
      const friendlyError = new Error(errorMessage);
      friendlyError.response = error.response;
      friendlyError.status = error.response?.status;
      throw friendlyError;
    }
  }

  /**
   * Verify payment status
   */
  async verifyPaymentStatus(fawaterakInvoiceId) {
    if (!this.config) {
      throw new Error('Service not initialized. Call init() first.');
    }

    try {
      const response = await axios.get(
        `${this.baseUrl}/getInvoiceDetails?invoiceId=${fawaterakInvoiceId}`,
        {
          headers: {
            'Authorization': `Bearer ${this.config.apiKey}`,
            'Content-Type': 'application/json'
          },
          timeout: 10000
        }
      );

      if (response.data?.status === 'success' && response.data?.data) {
        const invoiceData = response.data.data;
        return {
          success: true,
          paymentStatus: invoiceData.invoice_status || invoiceData.status,
          paymentMethod: invoiceData.payment_method,
          invoiceId: invoiceData.invoice_id || fawaterakInvoiceId
        };
      }

      return {
        success: false,
        paymentStatus: 'unknown'
      };
    } catch (error) {
      logger.error('Error verifying Fawaterak payment:', {
        companyId: this.companyId,
        fawaterakInvoiceId,
        error: error.message
      });

      return {
        success: false,
        paymentStatus: 'error',
        error: error.message
      };
    }
  }

  /**
   * Get notification URL (webhook)
   */
  getNotificationUrl(orderId = null) {
    let url = `${this.backendUrl}/api/v1/orders/webhook/fawaterak_json/${this.companyId}`;
    if (orderId) {
      url += `?orderId=${orderId}`;
    }
    return url;
  }

  /**
   * Get redirection URL
   */
  getRedirectionUrl(orderId = null) {
    const frontendUrl = process.env.FRONTEND_URL || 'https://workflow.anmka.com';
    let url = `${frontendUrl}/catalog/${this.companyId}/order-success`;
    if (orderId) {
      url += `?orderId=${orderId}`;
    }
    return url;
  }

  /**
   * Get IFrame Configuration for checkout (same as payment.service.js)
   */
  getIframeConfig(options) {
    if (!this.config) {
      throw new Error('Service not initialized. Call init() first.');
    }

    const {
      amount,
      currency = 'EGP',
      customer,
      items = [],
      orderId,
      orderNumber,
    } = options;

    const hashKey = this.generateHashKey();

    return {
      envType: this.config.environment,
      hashKey: hashKey,
      style: { listing: 'horizontal' },
      version: '0',
      requestBody: {
        cartTotal: amount.toString(),
        currency: currency,
        customer: {
          first_name: customer.firstName || customer.name?.split(' ')[0] || 'Customer',
          last_name: customer.lastName || customer.name?.split(' ').slice(1).join(' ') || '',
          email: customer.email || '',
          phone: customer.phone || '',
          address: customer.address || ''
        },
        redirectionUrls: {
          successUrl: `${this.domain}/catalog/${this.companyId}/order-success?orderId=${orderId}&status=success&payment_status=paid`,
          failUrl: `${this.domain}/catalog/${this.companyId}/order-success?orderId=${orderId}&status=failed&payment_status=failed`,
          pendingUrl: `${this.domain}/catalog/${this.companyId}/order-success?orderId=${orderId}&status=pending&payment_status=pending`
        },
        cartItems: items.map(item => ({
          name: item.name || 'Product',
          price: (item.price || item.amount || 0).toString(),
          quantity: (item.quantity || 1).toString()
        })),
        payLoad: {
          companyId: this.companyId,
          orderId: orderId,
          orderNumber: orderNumber,
          timestamp: Date.now().toString()
        }
      }
    };
  }
}

// Export singleton instance
export const fawaterakService = new FawaterakService();
