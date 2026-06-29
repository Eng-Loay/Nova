/**
 * ===========================================
 * Fawaterak Payment Integration Service
 * ===========================================
 * Handles payment processing via Fawaterak gateway
 */

import crypto from 'crypto';
import axios from 'axios';
import nodemailer from 'nodemailer';
import { prisma } from '../config/database.js';
import { logger } from '../config/logger.js';
import { smsService } from './sms.service.js';
import { leadsService } from './leads.service.js';

class PaymentService {
  constructor() {
    this.apiKey = process.env.FAWATERAK_API_KEY || '';
    this.vendorKey = process.env.FAWATERAK_VENDOR_KEY || '';
    this.providerKey = process.env.FAWATERAK_PROVIDER_KEY || 'FAWATERAK.20134';
    this.environment = process.env.FAWATERAK_ENV || 'live';
    this.baseUrl = this.environment === 'live' 
      ? 'https://app.fawaterk.com/api/v2' 
      : 'https://staging.fawaterk.com/api/v2';
    this.domain = process.env.FRONTEND_URL || 'https://workflow.anmka.com';
    this.backendUrl = process.env.BACKEND_URL || 'https://workflow.anmka.com/chatbot-api';
    
    // Log webhook URL for debugging
    logger.info('Fawaterak webhook URL (JSON format):', `${this.backendUrl}/api/v1/subscriptions/webhook/fawaterak_json`);
    logger.info('⚠️  IMPORTANT: Webhook URL MUST end with _json to receive data in JSON format');
    
    logger.info('Payment service initialized', { 
      environment: this.environment, 
      baseUrl: this.baseUrl,
      hasApiKey: !!this.apiKey,
      hasVendorKey: !!this.vendorKey
    });
  }

  /**
   * Generate HMAC SHA256 Hash Key for IFrame
   */
  generateHashKey() {
    const queryParam = `Domain=${this.domain}&ProviderKey=${this.providerKey}`;
    const hash = crypto.createHmac('sha256', this.vendorKey).update(queryParam).digest('hex');
    return hash;
  }

  /**
   * Create invoice via Fawaterak API
   */
  async createInvoice(options) {
    const {
      companyId,
      planId,
      amount,
      currency = 'EGP',
      customer,
      items,
      dueDate
    } = options;

    try {
      // Generate invoice number
      const invoiceNumber = `INV-${Date.now()}-${Math.random().toString(36).substr(2, 9).toUpperCase()}`;

      logger.info('Creating invoice:', { companyId, planId, amount, currency, customer: customer?.email });

      // Create invoice in database first
      const invoice = await prisma.invoice.create({
        data: {
          companyId,
          invoiceNumber,
          amount,
          currency,
          status: 'PENDING',
          items: JSON.stringify(items.map(item => ({ ...item, planId }))),
          dueDate: dueDate || new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        }
      });

      // Use createInvoiceLink endpoint (the correct Fawaterak API endpoint)
      let response;
      let paymentUrl = null;
      let fawaterakId = null;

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
            name: item.name || 'Subscription Plan',
            price: parseFloat(item.price).toFixed(2),
            quantity: String(item.quantity || 1)
          })),
          redirectionUrls: {
            // Add Fawaterak payment info to URL for immediate verification
            // CRITICAL: Include invoice_number from our system so we can find the invoice when user returns
            successUrl: `${this.domain}/chatbot/dashboard/subscriptions?status=success&invoice=${invoice.id}&invoice_number=${encodeURIComponent(invoice.invoiceNumber)}&payment_status=paid${fawaterakId ? `&fawaterak_id=${fawaterakId}` : ''}`,
            failUrl: `${this.domain}/chatbot/dashboard/subscriptions?status=failed&invoice=${invoice.id}&invoice_number=${encodeURIComponent(invoice.invoiceNumber)}&payment_status=failed`,
            pendingUrl: `${this.domain}/chatbot/dashboard/subscriptions?status=pending&invoice=${invoice.id}&invoice_number=${encodeURIComponent(invoice.invoiceNumber)}&payment_status=pending`
          },
          // CRITICAL: Webhook URL MUST end with _json to receive data in JSON format
          webhookUrl: `${this.backendUrl}/api/v1/subscriptions/webhook/fawaterak_json`
        };

        logger.info('Fawaterak createInvoiceLink payload:', JSON.stringify(createInvoiceLinkPayload, null, 2));

        response = await axios.post(`${this.baseUrl}/createInvoiceLink`, createInvoiceLinkPayload, {
          headers: {
            'Authorization': `Bearer ${this.apiKey}`,
            'Content-Type': 'application/json'
          },
          timeout: 30000
        });

        logger.info('Fawaterak createInvoiceLink response:', JSON.stringify(response.data, null, 2));

        // Extract payment URL from response
        if (response.data?.status === 'success' && response.data?.data) {
          const data = response.data.data;
          paymentUrl = data.url;
          fawaterakId = data.invoiceId;
          
          logger.info('Payment URL obtained successfully:', { paymentUrl, fawaterakId });
        }
      } catch (apiError) {
        logger.error('Fawaterak createInvoiceLink failed:', {
          error: apiError.response?.data || apiError.message,
          status: apiError.response?.status
        });
        throw apiError;
      }

      // Update invoice with Fawaterak reference
      if (fawaterakId) {
        await prisma.invoice.update({
          where: { id: invoice.id },
          data: { paymentId: fawaterakId.toString() }
        });
      }

      // If we got a payment URL, return it
      if (paymentUrl) {
        logger.info('Payment URL obtained:', paymentUrl);
        return {
          invoice,
          paymentUrl,
          fawaterakInvoiceId: fawaterakId
        };
      }

      // Fallback to IFrame if no direct URL
      logger.info('No direct payment URL, falling back to IFrame');
      return {
        invoice,
        paymentUrl: null,
        useIframe: true,
        iframeConfig: this.getIframeConfig({
          amount,
          currency,
          customer,
          items,
          companyId,
          planId,
          invoiceId: invoice.id, // CRITICAL: Pass invoiceId to IFrame config
          invoiceNumber: invoice.invoiceNumber // CRITICAL: Pass invoiceNumber to IFrame config
        })
      };

    } catch (error) {
      logger.error('Failed to create Fawaterak invoice:', { 
        error: error.message, 
        response: error.response?.data,
        status: error.response?.status
      });
      
      // Return IFrame config as fallback
      logger.info('Falling back to IFrame payment method');
      
      // Create invoice in DB if not created
      let invoice = await prisma.invoice.findFirst({
        where: { companyId },
        orderBy: { createdAt: 'desc' }
      });
      
      if (!invoice) {
        const invoiceNumber = `INV-${Date.now()}-${Math.random().toString(36).substr(2, 9).toUpperCase()}`;
        invoice = await prisma.invoice.create({
          data: {
            companyId,
            invoiceNumber,
            amount,
            currency,
            status: 'PENDING',
            items: JSON.stringify(items.map(item => ({ ...item, planId }))),
            dueDate: dueDate || new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
          }
        });
      }
      
      return {
        invoice,
        paymentUrl: null,
        useIframe: true,
        iframeConfig: this.getIframeConfig({
          amount,
          currency,
          customer,
          items,
          companyId,
          planId,
          invoiceId: invoice.id, // CRITICAL: Pass invoiceId to IFrame config
          invoiceNumber: invoice.invoiceNumber // CRITICAL: Pass invoiceNumber to IFrame config
        }),
        error: error.response?.data?.message || error.message
      };
    }
  }

  /**
   * Get IFrame Configuration for checkout
   */
  getIframeConfig(options) {
    const {
      amount,
      currency = 'EGP',
      customer,
      items,
      companyId,
      planId,
      redirectUrls,
      invoiceId, // Internal invoice ID
      invoiceNumber // Invoice number from our system
    } = options;

    const hashKey = this.generateHashKey();

    // Get invoice number if not provided but invoiceId is available
    let finalInvoiceNumber = invoiceNumber;
    if (!finalInvoiceNumber && invoiceId) {
      // Try to get invoice number from database (async, but we'll handle it)
      // For now, we'll pass invoiceId and get invoiceNumber in the route handler
    }

    return {
      envType: this.environment,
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
          // Add payment_status and invoice_number to URLs for immediate verification
          successUrl: redirectUrls?.success || `${this.domain}/chatbot/dashboard/subscriptions?status=success${invoiceId ? `&invoice=${invoiceId}` : ''}${invoiceNumber ? `&invoice_number=${encodeURIComponent(invoiceNumber)}` : ''}&payment_status=paid`,
          failUrl: redirectUrls?.fail || `${this.domain}/chatbot/dashboard/subscriptions?status=failed${invoiceId ? `&invoice=${invoiceId}` : ''}${invoiceNumber ? `&invoice_number=${encodeURIComponent(invoiceNumber)}` : ''}&payment_status=failed`,
          pendingUrl: redirectUrls?.pending || `${this.domain}/chatbot/dashboard/subscriptions?status=pending${invoiceId ? `&invoice=${invoiceId}` : ''}${invoiceNumber ? `&invoice_number=${encodeURIComponent(invoiceNumber)}` : ''}&payment_status=pending`
        },
        cartItems: items.map(item => ({
          name: item.name,
          price: item.price.toString(),
          quantity: item.quantity?.toString() || '1'
        })),
        payLoad: {
          companyId: companyId,
          planId: planId,
          invoiceId: invoiceId, // CRITICAL: Add invoiceId to payload for webhook matching
          invoiceNumber: invoiceNumber, // CRITICAL: Add invoiceNumber to payload for webhook matching
          timestamp: Date.now().toString()
        }
      }
    };
  }

  /**
   * Verify invoice payment status from Fawaterak API
   */
  async verifyPaymentStatus(fawaterakInvoiceId) {
    try {
      if (!fawaterakInvoiceId) {
        throw new Error('Fawaterak invoice ID is required');
      }

      logger.info(`Verifying payment status for Fawaterak invoice: ${fawaterakInvoiceId}`);

      // Try multiple possible endpoints
      const endpoints = [
        `${this.baseUrl}/getInvoiceStatus`,
        `${this.baseUrl}/invoiceStatus`,
        `${this.baseUrl}/getInvoice`,
        `${this.baseUrl}/invoice/${fawaterakInvoiceId}`
      ];

      let lastError = null;

      for (const endpoint of endpoints) {
        try {
          // Try GET with query params
          let response = await axios.get(endpoint, {
            params: { invoiceId: fawaterakInvoiceId },
            headers: {
              'Authorization': `Bearer ${this.apiKey}`,
              'Content-Type': 'application/json'
            },
            timeout: 30000
          });

          logger.info(`Fawaterak API response from ${endpoint}:`, JSON.stringify(response.data, null, 2));

          // Check if response is successful
          if (response.data) {
            const invoiceData = response.data.data || response.data;
            
            // Extract payment status from various possible fields
            const paymentStatus = invoiceData.paymentStatus || invoiceData.payment_status || 
                                 invoiceData.status || invoiceData.order_status ||
                                 invoiceData.invoice_status;

            if (paymentStatus) {
              return {
                success: true,
                invoiceId: invoiceData.invoiceId || invoiceData.invoice_id || fawaterakInvoiceId,
                paymentStatus: paymentStatus,
                paymentMethod: invoiceData.paymentMethod || invoiceData.payment_method,
                transactionId: invoiceData.transactionId || invoiceData.transaction_id || 
                              invoiceData.referenceNumber || invoiceData.reference_number,
                amount: invoiceData.amount || invoiceData.cartTotal,
                currency: invoiceData.currency
              };
            }
          }

          // If we got a response but no status, try POST
          if (endpoint.includes('getInvoiceStatus') || endpoint.includes('invoiceStatus')) {
            response = await axios.post(endpoint, {
              invoiceId: fawaterakInvoiceId
            }, {
              headers: {
                'Authorization': `Bearer ${this.apiKey}`,
                'Content-Type': 'application/json'
              },
              timeout: 30000
            });

            logger.info(`Fawaterak API POST response from ${endpoint}:`, JSON.stringify(response.data, null, 2));

            if (response.data) {
              const invoiceData = response.data.data || response.data;
              const paymentStatus = invoiceData.paymentStatus || invoiceData.payment_status || 
                                   invoiceData.status || invoiceData.order_status;

              if (paymentStatus) {
                return {
                  success: true,
                  invoiceId: invoiceData.invoiceId || invoiceData.invoice_id || fawaterakInvoiceId,
                  paymentStatus: paymentStatus,
                  paymentMethod: invoiceData.paymentMethod || invoiceData.payment_method,
                  transactionId: invoiceData.transactionId || invoiceData.transaction_id,
                  amount: invoiceData.amount || invoiceData.cartTotal,
                  currency: invoiceData.currency
                };
              }
            }
          }
        } catch (endpointError) {
          lastError = endpointError;
          logger.warn(`Failed to verify from ${endpoint}:`, endpointError.message);
          // Continue to next endpoint
          continue;
        }
      }

      // If all endpoints failed, return error
      logger.error('All Fawaterak API endpoints failed:', lastError?.message);
      return { 
        success: false, 
        message: 'Unable to verify payment status from Fawaterak API',
        error: lastError?.message 
      };
    } catch (error) {
      logger.error('Failed to verify payment status from Fawaterak:', {
        error: error.message,
        response: error.response?.data,
        status: error.response?.status
      });
      return { 
        success: false, 
        message: error.message,
        error: error.response?.data 
      };
    }
  }

  /**
   * Process payment webhook from Fawaterak
   */
  async processWebhook(data) {
    try {
      logger.info('Processing Fawaterak webhook:', JSON.stringify(data, null, 2));
      
      // Fawaterak webhook format (according to documentation):
      // {
      //   "invoice_id": 1000430,
      //   "invoice_key": "69zpnFIcIPYNBwG",
      //   "payment_method": "Fawry",
      //   "invoice_status": "paid",
      //   "pay_load": null or Obj,
      //   "referenceNumber": "982443480"
      // }
      
      // Extract invoice ID (Fawaterak invoice ID)
      const invoiceId = data.invoice_id || data.invoiceId || data.fawaterkInvoiceId || 
                       data.id || data.fawry_ref || data.invoice_key || 
                       data.data?.invoice_id || data.data?.invoiceId;
      
      // Extract payment status - Fawaterak uses 'invoice_status' field
      const paymentStatus = data.invoice_status || data.payment_status || data.paymentStatus || 
                           data.status || data.order_status || data.data?.invoice_status || 
                           data.data?.payment_status || data.data?.status;
      
      const paymentMethod = data.payment_method || data.paymentMethod || 
                           data.pay_load?.payment_method || data.data?.payment_method || 'card';
      
      const transactionId = data.referenceNumber || data.transaction_id || data.transactionId || 
                          data.fawry_ref || data.data?.transaction_id || data.data?.referenceNumber;

      // Check for nested payload data
      const payloadData = data.payLoad || data.pay_load || data.payload || data.data?.payload || {};

      logger.info('Extracted webhook data:', {
        invoiceId,
        paymentStatus,
        paymentMethod,
        transactionId,
        payloadData,
        invoiceKey: data.invoice_key
      });

      if (!invoiceId && !payloadData.invoiceId) {
        logger.warn('No invoice ID in webhook data. Full data:', JSON.stringify(data, null, 2));
        return { success: false, message: 'No invoice ID provided' };
      }

      // Find invoice by Fawaterak ID (try multiple formats)
      let invoice = null;
      
      if (invoiceId) {
        // Try exact match
        invoice = await prisma.invoice.findFirst({
          where: { paymentId: invoiceId.toString() }
        });

        // Try without leading zeros or with different formatting
        if (!invoice) {
          const normalizedId = invoiceId.toString().replace(/^0+/, '');
          invoice = await prisma.invoice.findFirst({
            where: {
              OR: [
                { paymentId: normalizedId },
                { paymentId: { contains: normalizedId } }
              ]
            }
          });
        }
      }

      // Try finding by our internal invoice ID if passed in payload
      if (!invoice && payloadData.invoiceId) {
        invoice = await prisma.invoice.findUnique({
          where: { id: payloadData.invoiceId }
        });
        
        // If invoice found but doesn't have paymentId, update it
        if (invoice && invoiceId && !invoice.paymentId) {
          logger.info(`Updating invoice ${invoice.id} with Fawaterak payment ID ${invoiceId}`);
          await prisma.invoice.update({
            where: { id: invoice.id },
            data: { paymentId: invoiceId.toString() }
          });
          invoice.paymentId = invoiceId.toString();
        }
      }

      // Try finding by company ID and pending status (most recent)
      if (!invoice && payloadData.companyId) {
        invoice = await prisma.invoice.findFirst({
          where: { 
            companyId: payloadData.companyId,
            status: 'PENDING'
          },
          orderBy: { createdAt: 'desc' }
        });
      }

      // Try finding by invoice number if available in webhook data or payload
      const invoiceNumberFromData = data.invoice_number || payloadData.invoiceNumber || data.invoiceNumber;
      if (!invoice && invoiceNumberFromData) {
        logger.info(`Trying to find invoice by invoice number: ${invoiceNumberFromData}`);
        invoice = await prisma.invoice.findFirst({
          where: { 
            invoiceNumber: invoiceNumberFromData,
            ...(payloadData.companyId ? { companyId: payloadData.companyId } : {})
          }
        });
      }

      // Try finding by amount and company (last resort)
      if (!invoice && payloadData.companyId && data.amount) {
        const amount = parseFloat(data.amount) || parseFloat(data.cartTotal);
        if (amount) {
          invoice = await prisma.invoice.findFirst({
            where: {
              companyId: payloadData.companyId,
              amount: amount,
              status: 'PENDING'
            },
            orderBy: { createdAt: 'desc' }
          });
        }
      }

      // If still not found and we have invoiceId, try to verify from Fawaterak API
      if (!invoice && invoiceId) {
        logger.info(`Invoice not found in DB, verifying with Fawaterak API for ID: ${invoiceId}`);
        try {
          const verification = await this.verifyPaymentStatus(invoiceId);
          if (verification.success) {
            // Try to find by amount and company if we have payload
            if (payloadData.companyId && verification.amount) {
              invoice = await prisma.invoice.findFirst({
                where: {
                  companyId: payloadData.companyId,
                  amount: parseFloat(verification.amount),
                  status: 'PENDING'
                },
                orderBy: { createdAt: 'desc' }
              });
            }
          }
        } catch (verifyError) {
          logger.error('Failed to verify from Fawaterak API:', verifyError);
        }
      }

      if (!invoice) {
        logger.warn(`Invoice not found for Fawaterak ID: ${invoiceId}. Searched with:`, {
          invoiceId,
          payloadData,
          searchedByPaymentId: !!invoiceId,
          searchedByPayloadInvoiceId: !!payloadData.invoiceId,
          searchedByCompanyId: !!payloadData.companyId
        });
        return { success: false, message: 'Invoice not found' };
      }

      // Map Fawaterak status to our status
      let status = 'PENDING';
      const statusLower = paymentStatus?.toString().toLowerCase();
      
      if (statusLower === 'paid' || statusLower === 'success' || statusLower === 'completed' || 
          statusLower === 'new' || statusLower === 'successful' || statusLower === 'done') {
        status = 'PAID';
      } else if (statusLower === 'failed' || statusLower === 'declined' || 
                 statusLower === 'cancelled' || statusLower === 'expired' || 
                 statusLower === 'rejected' || statusLower === 'error') {
        status = 'FAILED';
      } else if (statusLower === 'pending' || statusLower === 'processing' || 
                 statusLower === 'unpaid' || statusLower === 'waiting') {
        status = 'PENDING';
      }

      // If status is still PENDING but we have invoiceId, verify from API
      if (status === 'PENDING' && invoiceId && invoice.status === 'PENDING') {
        try {
          const verification = await this.verifyPaymentStatus(invoiceId);
          if (verification.success) {
            const verifiedStatus = verification.paymentStatus?.toLowerCase();
            if (verifiedStatus === 'paid' || verifiedStatus === 'success' || verifiedStatus === 'completed') {
              status = 'PAID';
              logger.info(`Payment verified as PAID from Fawaterak API for invoice ${invoice.id}`);
            }
          }
        } catch (verifyError) {
          logger.warn('Could not verify payment status from API, using webhook status:', verifyError.message);
        }
      }

      logger.info(`Updating invoice ${invoice.id} status from ${invoice.status} to ${status}`);

      // Update paymentId if we have it and invoice doesn't
      const updateData = {
        status,
        paymentMethod: paymentMethod || invoice.paymentMethod,
        paidAt: status === 'PAID' ? new Date() : invoice.paidAt
      };
      
      // Always update paymentId if we have it (even if status hasn't changed)
      if (invoiceId && (!invoice.paymentId || invoice.paymentId !== invoiceId.toString())) {
        updateData.paymentId = invoiceId.toString();
        logger.info(`Updating invoice ${invoice.id} paymentId to ${invoiceId}`);
      }

      // Only update if status changed or paymentId needs updating
      if (invoice.status !== status || (invoiceId && invoice.paymentId !== invoiceId.toString())) {
        // Update invoice
        await prisma.invoice.update({
          where: { id: invoice.id },
          data: updateData
        });

        logger.info(`Invoice ${invoice.id} updated successfully to ${status}`);

        // If paid, activate subscription
        if (status === 'PAID') {
          try {
            logger.info(`Activating subscription for invoice ${invoice.id}...`);
            await this.activateSubscription(invoice);
            logger.info(`✅ Subscription activated successfully for invoice ${invoice.id}`);
          } catch (activationError) {
            logger.error(`❌ Failed to activate subscription for invoice ${invoice.id}:`, activationError);
            // Don't throw - invoice is already marked as paid
            // But log the error for manual intervention
          }
        }

        // If failed, create notification
        if (status === 'FAILED') {
          await prisma.notification.create({
            data: {
              companyId: invoice.companyId,
              type: 'PAYMENT_FAILED',
              title: 'Payment Failed',
              titleAr: 'فشل الدفع',
              message: 'Your payment could not be processed. Please try again.',
              messageAr: 'تعذر معالجة الدفع. يرجى المحاولة مرة أخرى.',
              actionUrl: '/dashboard/subscriptions',
              actionText: 'Try Again',
              actionTextAr: 'حاول مرة أخرى'
            }
          });
        }
      } else {
        logger.info(`Invoice ${invoice.id} status already ${status}, no update needed`);
      }

      return { success: true, status, invoiceId: invoice.id, updated: invoice.status !== status };

    } catch (error) {
      logger.error('Failed to process payment webhook:', error);
      throw error;
    }
  }

  /**
   * Activate subscription after successful payment
   * Prevents double-activation by checking for existing active subscriptions
   */
  async activateSubscription(invoice) {
    try {
      // CRITICAL: Check if subscription already exists for this invoice
      // This prevents double-activation if webhook and redirect both trigger
      const existingSubscriptionForInvoice = await prisma.subscription.findFirst({
        where: {
          companyId: invoice.companyId,
          paymentId: invoice.paymentId || invoice.id,
          status: { in: ['ACTIVE', 'EXPIRED'] }
        },
        orderBy: { createdAt: 'desc' }
      });

      if (existingSubscriptionForInvoice && existingSubscriptionForInvoice.status === 'ACTIVE') {
        logger.info(`Active subscription already exists for invoice ${invoice.id}, skipping activation`);
        return existingSubscriptionForInvoice;
      }

      // Also check if there's any active subscription for this company
      const existingActiveSubscription = await prisma.subscription.findFirst({
        where: {
          companyId: invoice.companyId,
          status: 'ACTIVE'
        }
      });

      if (existingActiveSubscription) {
        logger.info(`Active subscription already exists for company ${invoice.companyId}, will update instead of creating new`);
        // Update existing subscription instead of creating new one
        const items = typeof invoice.items === 'string' 
          ? JSON.parse(invoice.items) 
          : invoice.items;

        const planItem = items?.find(item => item.planId);
        
        if (!planItem) {
          logger.warn('No plan found in invoice items');
          return existingActiveSubscription;
        }

        const plan = await prisma.subscriptionPlan.findUnique({
          where: { id: planItem.planId }
        });

        if (!plan) {
          logger.warn(`Plan not found: ${planItem.planId}`);
          return existingActiveSubscription;
        }

        // Calculate new end date (extend from current end date or now)
        const currentEndDate = new Date(existingActiveSubscription.endDate);
        const now = new Date();
        const baseDate = currentEndDate > now ? currentEndDate : now;
        const endDate = new Date(baseDate);
        
        // Check if plan is free (price = 0) - set very long expiry (100 years)
        const planPrice = parseFloat(plan.price || 0);
        if (planPrice === 0) {
          endDate.setFullYear(endDate.getFullYear() + 100);
        } else if (plan.billingCycle === 'YEARLY') {
          endDate.setFullYear(endDate.getFullYear() + 1);
        } else {
          endDate.setMonth(endDate.getMonth() + 1);
        }

        // Update existing subscription
        const updatedSubscription = await prisma.subscription.update({
          where: { id: existingActiveSubscription.id },
          data: {
            planId: plan.id,
            amount: invoice.amount,
            currency: invoice.currency,
            paymentMethod: invoice.paymentMethod,
            paymentId: invoice.paymentId,
            endDate,
            status: 'ACTIVE'
          }
        });

        // Update company
        let planType = 'BASIC';
        if (plan.name.toLowerCase().includes('pro')) {
          planType = 'PRO';
        } else if (plan.name.toLowerCase().includes('enterprise')) {
          planType = 'ENTERPRISE';
        }

        await prisma.company.update({
          where: { id: invoice.companyId },
          data: {
            plan: planType,
            subscriptionId: updatedSubscription.id,
            subscriptionStartDate: existingActiveSubscription.startDate,
            subscriptionEndDate: endDate,
            messageLimit: plan.messageLimit
          }
        });

        logger.info(`Subscription updated for company ${invoice.companyId}`);
        return updatedSubscription;
      }

      const items = typeof invoice.items === 'string' 
        ? JSON.parse(invoice.items) 
        : invoice.items;

      const planItem = items?.find(item => item.planId);
      
      if (!planItem) {
        logger.warn('No plan found in invoice items');
        return;
      }

      const plan = await prisma.subscriptionPlan.findUnique({
        where: { id: planItem.planId }
      });

      if (!plan) {
        logger.warn(`Plan not found: ${planItem.planId}`);
        return;
      }

      // Calculate end date
      const startDate = new Date();
      const endDate = new Date();
      
      // Check if plan is free (price = 0) - set very long expiry (100 years)
      const planPrice = parseFloat(plan.price || 0);
      if (planPrice === 0) {
        endDate.setFullYear(endDate.getFullYear() + 100);
      } else if (plan.billingCycle === 'YEARLY') {
        endDate.setFullYear(endDate.getFullYear() + 1);
      } else {
        endDate.setMonth(endDate.getMonth() + 1);
      }

      // Create subscription with transaction to ensure atomicity
      const subscription = await prisma.$transaction(async (tx) => {
        // Double-check no active subscription was created in the meantime
        const checkSubscription = await tx.subscription.findFirst({
          where: {
            companyId: invoice.companyId,
            status: 'ACTIVE'
          }
        });

        if (checkSubscription) {
          logger.info(`Active subscription found during transaction, returning existing`);
          return checkSubscription;
        }

        // Create subscription
        return await tx.subscription.create({
          data: {
            companyId: invoice.companyId,
            planId: plan.id,
            status: 'ACTIVE',
            startDate,
            endDate,
            amount: invoice.amount,
            currency: invoice.currency,
            paymentMethod: invoice.paymentMethod,
            paymentId: invoice.paymentId
          }
        });
      });

      // Update company
      let planType = 'BASIC';
      if (plan.name.toLowerCase().includes('pro')) {
        planType = 'PRO';
      } else if (plan.name.toLowerCase().includes('enterprise')) {
        planType = 'ENTERPRISE';
      }

      await prisma.company.update({
        where: { id: invoice.companyId },
        data: {
          plan: planType,
          subscriptionId: subscription.id,
          subscriptionStartDate: startDate,
          subscriptionEndDate: endDate,
          messagesUsed: 0,
          messageLimit: plan.messageLimit
        }
      });

      // Create notification
      await prisma.notification.create({
        data: {
          companyId: invoice.companyId,
          type: 'SUBSCRIPTION_RENEWED',
          title: 'Subscription Activated',
          titleAr: 'تم تفعيل الاشتراك',
          message: `Your ${plan.name} subscription has been activated successfully.`,
          messageAr: `تم تفعيل اشتراك ${plan.nameAr || plan.name} بنجاح.`,
          actionUrl: '/dashboard/subscriptions',
          actionText: 'View Subscription',
          actionTextAr: 'عرض الاشتراك'
        }
      });

      // Send confirmation email
      await this.sendPaymentConfirmationEmail(invoice, plan, subscription);

      // Send SMS notification (short message to save credit)
      try {
        const company = await prisma.company.findUnique({
          where: { id: invoice.companyId },
          include: { 
            users: { 
              take: 1,
              orderBy: { createdAt: 'asc' } // Get first user (usually the owner)
            } 
          }
        });

        if (company && company.users[0]) {
          const user = company.users[0];
          const phone = company.phone || user.phone;
          const userName = user.name || company.name;

          if (phone) {
            await smsService.sendSubscriptionActivatedSms(
              phone,
              userName,
              plan.nameAr || plan.name,
              invoice.companyId
            );
            logger.info(`Subscription activation SMS sent to ${phone} for company ${invoice.companyId}`);
          } else {
            logger.warn(`No phone number found for company ${invoice.companyId}, skipping SMS`);
          }
        }
      } catch (smsError) {
        // Don't fail subscription activation if SMS fails
        logger.error('Failed to send subscription activation SMS:', smsError);
      }

      // Remove user from leads (they are now a paying customer)
      try {
        // Find the user for this company
        const companyUser = await prisma.user.findFirst({
          where: { companyId: invoice.companyId }
        });
        if (companyUser) {
          await leadsService.removeLead(companyUser.id, subscription.id);
        }
      } catch (leadError) {
        logger.error('Failed to remove lead after subscription:', leadError.message);
      }
      logger.info(`Subscription activated for company ${invoice.companyId}`);

    } catch (error) {
      logger.error('Failed to activate subscription:', error);
      throw error;
    }
  }

  /**
   * Get subscription plans
   * @param {string} businessType - 'ai', 'ecommerce', or null for all
   */
  async getPlans(businessType = null) {
    const where = { isActive: true };
    
    // Filter by allowed user types
    if (businessType) {
      where.OR = [
        { allowedUserTypes: null }, // null means 'all'
        { allowedUserTypes: 'all' },
        { allowedUserTypes: businessType }
      ];
    } else {
      // If no businessType specified, show all plans (including those with restrictions)
      // This is for admin views
    }
    
    return await prisma.subscriptionPlan.findMany({
      where,
      orderBy: { sortOrder: 'asc' }
    });
  }

  /**
   * Verify webhook signature (optional security)
   */
  verifyWebhookSignature(payload, signature) {
    if (!this.vendorKey || !signature) return true; // Skip if not configured
    
    const expectedSignature = crypto
      .createHmac('sha256', this.vendorKey)
      .update(JSON.stringify(payload))
      .digest('hex');
    
    return signature === expectedSignature;
  }

  /**
   * Check and handle expired subscriptions
   */
  async checkExpiredSubscriptions() {
    try {
      const expiredSubscriptions = await prisma.subscription.findMany({
        where: {
          status: 'ACTIVE',
          endDate: { lt: new Date() }
        },
        include: { company: true }
      });

      for (const subscription of expiredSubscriptions) {
        await prisma.subscription.update({
          where: { id: subscription.id },
          data: { status: 'EXPIRED' }
        });

        await prisma.company.update({
          where: { id: subscription.companyId },
          data: { plan: 'TRIAL', messageLimit: 0 }
        });

        await prisma.notification.create({
          data: {
            companyId: subscription.companyId,
            type: 'SUBSCRIPTION_EXPIRED',
            title: 'Subscription Expired',
            titleAr: 'انتهى الاشتراك',
            message: 'Your subscription has expired. Please renew to continue using the service.',
            messageAr: 'انتهى اشتراكك. يرجى التجديد للاستمرار في استخدام الخدمة.',
            actionUrl: '/dashboard/subscriptions',
            actionText: 'Renew Now',
            actionTextAr: 'تجديد الآن'
          }
        });

        logger.info(`Subscription expired for company ${subscription.companyId}`);
      }

      return expiredSubscriptions.length;
    } catch (error) {
      logger.error('Failed to check expired subscriptions:', error);
      throw error;
    }
  }

  /**
   * Check subscriptions expiring soon (within 7 days)
   */
  async checkExpiringSubscriptions() {
    try {
      const sevenDaysFromNow = new Date();
      sevenDaysFromNow.setDate(sevenDaysFromNow.getDate() + 7);

      const expiringSubscriptions = await prisma.subscription.findMany({
        where: {
          status: 'ACTIVE',
          endDate: {
            gt: new Date(),
            lte: sevenDaysFromNow
          }
        },
        include: { company: true, plan: true }
      });

      for (const subscription of expiringSubscriptions) {
        const daysRemaining = Math.ceil((new Date(subscription.endDate) - new Date()) / (1000 * 60 * 60 * 24));
        
        // Only notify once per 3 days
        const existingNotification = await prisma.notification.findFirst({
          where: {
            companyId: subscription.companyId,
            type: 'SUBSCRIPTION_EXPIRING',
            createdAt: { gte: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000) }
          }
        });

        if (!existingNotification) {
          await prisma.notification.create({
            data: {
              companyId: subscription.companyId,
              type: 'SUBSCRIPTION_EXPIRING',
              title: 'Subscription Expiring Soon',
              titleAr: 'اشتراكك على وشك الانتهاء',
              message: `Your subscription will expire in ${daysRemaining} days. Renew now to avoid service interruption.`,
              messageAr: `اشتراكك سينتهي خلال ${daysRemaining} أيام. جدد الآن لتجنب انقطاع الخدمة.`,
              actionUrl: '/dashboard/subscriptions',
              actionText: 'Renew Now',
              actionTextAr: 'تجديد الآن'
            }
          });

          logger.info(`Subscription expiring notification sent for company ${subscription.companyId}`);
        }
      }

      return expiringSubscriptions.length;
    } catch (error) {
      logger.error('Failed to check expiring subscriptions:', error);
      throw error;
    }
  }

  /**
   * Check trial expiration
   */
  async checkTrialExpiration() {
    try {
      const expiredTrials = await prisma.company.findMany({
        where: {
          plan: 'TRIAL',
          trialEndDate: { lt: new Date() }
        }
      });

      for (const company of expiredTrials) {
        await prisma.company.update({
          where: { id: company.id },
          data: { messageLimit: 0 }
        });

        const existingNotification = await prisma.notification.findFirst({
          where: {
            companyId: company.id,
            type: 'TRIAL_ENDED',
            createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) }
          }
        });

        if (!existingNotification) {
          await prisma.notification.create({
            data: {
              companyId: company.id,
              type: 'TRIAL_ENDED',
              title: 'Trial Ended',
              titleAr: 'انتهت التجربة المجانية',
              message: 'Your free trial has ended. Subscribe to continue using the service.',
              messageAr: 'انتهت تجربتك المجانية. اشترك للاستمرار في استخدام الخدمة.',
              actionUrl: '/dashboard/subscriptions',
              actionText: 'Subscribe Now',
              actionTextAr: 'اشترك الآن'
            }
          });
        }
      }

      return expiredTrials.length;
    } catch (error) {
      logger.error('Failed to check trial expiration:', error);
      throw error;
    }
  }

  /**
   * Send payment confirmation email
   */
  async sendPaymentConfirmationEmail(invoice, plan, subscription) {
    try {
      // Get company and user info
      const company = await prisma.company.findUnique({
        where: { id: invoice.companyId },
        include: { users: { take: 1 } }
      });

      if (!company || !company.users[0]?.email) {
        logger.warn('No email found for payment confirmation');
        return;
      }

      const user = company.users[0];
      const endDate = new Date(subscription.endDate).toLocaleDateString('ar-EG', {
        year: 'numeric',
        month: 'long',
        day: 'numeric'
      });

      // Create email transporter
      const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST || 'smtp.gmail.com',
        port: parseInt(process.env.SMTP_PORT || '587'),
        secure: process.env.SMTP_SECURE === 'true',
        auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS
        }
      });

      const emailHtml = `
        <!DOCTYPE html>
        <html dir="rtl" lang="ar">
        <head>
          <meta charset="UTF-8">
          <style>
            body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background: #f5f5f5; margin: 0; padding: 20px; }
            .container { max-width: 600px; margin: 0 auto; background: white; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 6px rgba(0,0,0,0.1); }
            .header { background: linear-gradient(135deg, #3b82f6, #8b5cf6); padding: 30px; text-align: center; }
            .header h1 { color: white; margin: 0; font-size: 24px; }
            .content { padding: 30px; }
            .success-icon { width: 60px; height: 60px; background: #22c55e; border-radius: 50%; margin: 0 auto 20px; display: flex; align-items: center; justify-content: center; }
            .success-icon svg { width: 30px; height: 30px; fill: white; }
            .plan-card { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 20px; margin: 20px 0; }
            .plan-name { font-size: 20px; font-weight: bold; color: #1e293b; margin-bottom: 10px; }
            .plan-price { font-size: 28px; font-weight: bold; color: #3b82f6; }
            .details { margin: 20px 0; }
            .detail-row { display: flex; justify-content: space-between; padding: 10px 0; border-bottom: 1px solid #e2e8f0; }
            .detail-label { color: #64748b; }
            .detail-value { color: #1e293b; font-weight: 500; }
            .footer { background: #f8fafc; padding: 20px; text-align: center; color: #64748b; font-size: 14px; }
            .btn { display: inline-block; background: #3b82f6; color: white; padding: 12px 24px; border-radius: 8px; text-decoration: none; margin-top: 20px; }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="header">
              <h1>🎉 تم تأكيد الدفع بنجاح!</h1>
            </div>
            <div class="content">
              <div style="text-align: center;">
                <div class="success-icon">
                  <svg viewBox="0 0 24 24"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg>
                </div>
                <h2 style="color: #22c55e; margin-bottom: 10px;">شكراً لك ${user.name}!</h2>
                <p style="color: #64748b;">تم تفعيل اشتراكك بنجاح</p>
              </div>
              
              <div class="plan-card">
                <div class="plan-name">${plan.nameAr || plan.name}</div>
                <div class="plan-price">${invoice.amount} ${invoice.currency}</div>
              </div>
              
              <div class="details">
                <div class="detail-row">
                  <span class="detail-label">رقم الفاتورة</span>
                  <span class="detail-value">${invoice.invoiceNumber}</span>
                </div>
                <div class="detail-row">
                  <span class="detail-label">تاريخ الدفع</span>
                  <span class="detail-value">${new Date().toLocaleDateString('ar-EG')}</span>
                </div>
                <div class="detail-row">
                  <span class="detail-label">صالح حتى</span>
                  <span class="detail-value">${endDate}</span>
                </div>
                <div class="detail-row">
                  <span class="detail-label">حد الرسائل</span>
                  <span class="detail-value">${plan.messageLimit.toLocaleString()} رسالة</span>
                </div>
              </div>
              
              <div style="text-align: center;">
                <a href="${this.domain}/chatbot/dashboard/subscriptions" class="btn">عرض الاشتراك</a>
              </div>
            </div>
            <div class="footer">
              <p>هذا البريد تم إرساله من منصة Anmka AI</p>
              <p>© ${new Date().getFullYear()} Anmka. جميع الحقوق محفوظة.</p>
            </div>
          </div>
        </body>
        </html>
      `;

      await transporter.sendMail({
        from: `"Anmka AI" <${process.env.SMTP_FROM || process.env.SMTP_USER}>`,
        to: user.email,
        subject: `✅ تم تأكيد اشتراكك في باقة ${plan.nameAr || plan.name}`,
        html: emailHtml
      });

      logger.info(`Payment confirmation email sent to ${user.email}`);

    } catch (error) {
      logger.error('Failed to send payment confirmation email:', error);
      // Don't throw - email failure shouldn't affect subscription
    }
  }
}

export const paymentService = new PaymentService();
