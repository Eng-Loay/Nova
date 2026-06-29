/**
 * ===========================================
 * Subscription Routes
 * ===========================================
 */

import express from 'express';
import { authenticate } from '../middleware/auth.js';
import { paymentService } from '../services/payment.service.js';
import { smsService } from '../services/sms.service.js';
import { prisma } from '../config/database.js';
import { logger } from '../config/logger.js';

const router = express.Router();

/**
 * Get all available subscription plans
 * Filters plans based on user's business type if authenticated
 */
router.get('/plans', authenticate, async (req, res, next) => {
  try {
    // Get user's business type from company
    let businessType = null;
    if (req.user?.company?.businessType) {
      // Map businessType: 'ecommerce' -> 'ecommerce', others -> 'ai'
      businessType = req.user.company.businessType === 'ecommerce' ? 'ecommerce' : 'ai';
    }
    
    const plans = await paymentService.getPlans(businessType);
    res.json({ success: true, data: plans });
  } catch (error) {
    next(error);
  }
});

/**
 * Get current company subscription with REAL data
 */
router.get('/current', authenticate, async (req, res, next) => {
  try {
    const company = await prisma.company.findUnique({
      where: { id: req.user.companyId },
      include: {
        subscriptions: {
          where: { status: 'ACTIVE' },
          include: { plan: true },
          orderBy: { createdAt: 'desc' },
          take: 1
        }
      }
    });

    if (!company) {
      return res.status(404).json({
        success: false,
        error: { message: 'Company not found' }
      });
    }

    // Calculate REAL messages used from database (count assistant messages)
    const messagesUsed = await prisma.message.count({
      where: {
        role: 'ASSISTANT',
        conversation: {
          companyId: company.id
        }
      }
    });

    // Update company's messagesUsed if different (sync)
    if (messagesUsed !== company.messagesUsed) {
      await prisma.company.update({
        where: { id: company.id },
        data: { messagesUsed }
      });
    }

    // Calculate trial status
    const now = new Date();
    const trialActive = company.plan === 'TRIAL' && company.trialEndDate && company.trialEndDate > now;
    const trialDaysRemaining = trialActive 
      ? Math.ceil((company.trialEndDate - now) / (1000 * 60 * 60 * 24))
      : 0;

    // Calculate subscription status
    const subscription = company.subscriptions[0];
    let subscriptionDaysRemaining = 0;
    let subscriptionExpired = false;
    
    if (subscription) {
      const endDate = new Date(subscription.endDate);
      subscriptionDaysRemaining = Math.ceil((endDate - now) / (1000 * 60 * 60 * 24));
      
      // Check if subscription expired
      if (endDate < now) {
        subscriptionExpired = true;
        // Mark subscription as expired
        await prisma.subscription.update({
          where: { id: subscription.id },
          data: { status: 'EXPIRED' }
        });
      }
    }

    // Get message limit based on ACTIVE plan
    let messageLimit = company.messageLimit;
    if (subscription && subscription.plan && !subscriptionExpired) {
      messageLimit = subscription.plan.messageLimit;
      
      // Sync message limit to company
      if (company.messageLimit !== messageLimit) {
        await prisma.company.update({
          where: { id: company.id },
          data: { messageLimit }
        });
      }
    }

    // Check if message limit exceeded
    const messageLimitExceeded = messagesUsed >= messageLimit;
    const messagesRemaining = Math.max(0, messageLimit - messagesUsed);

    // Check if plan should be blocked
    const planBlocked = (
      (company.plan === 'TRIAL' && !trialActive) ||
      (subscription && subscriptionExpired) ||
      messageLimitExceeded
    );

    // Get plan data (for ecommerce users - productLimit and orderLimit)
    let planData = null;
    if (subscription && subscription.plan) {
      planData = {
        productLimit: subscription.plan.productLimit,
        orderLimit: subscription.plan.orderLimit,
        messageLimit: subscription.plan.messageLimit,
        // Include all plan features
        ...subscription.plan
      };
    }

    // For ecommerce users: Get products count and orders this month
    let productsCount = null;
    let ordersThisMonth = null;
    let productLimitExceeded = false;
    let orderLimitExceeded = false;

    if (company.businessType === 'ecommerce') {
      // Count total products
      productsCount = await prisma.product.count({
        where: { companyId: company.id }
      });

      // Count orders this month
      const monthStart = new Date();
      monthStart.setDate(1);
      monthStart.setHours(0, 0, 0, 0);
      
      ordersThisMonth = await prisma.order.count({
        where: {
          companyId: company.id,
          createdAt: { gte: monthStart }
        }
      });

      // Check if limits exceeded
      if (planData?.productLimit !== null && planData?.productLimit !== undefined) {
        productLimitExceeded = productsCount >= planData.productLimit;
      }
      if (planData?.orderLimit !== null && planData?.orderLimit !== undefined) {
        orderLimitExceeded = ordersThisMonth >= planData.orderLimit;
      }
    }

    // استثناء: حسابات الشركات المسموح لها ربط القنوات بدون اشتراك
    const CHANNELS_EXEMPT_EMAILS = ['karim.samir.m.h.m@gmail.com'];
    const companyEmail = (company.email || '').toLowerCase().trim();
    const channelsExempt = CHANNELS_EXEMPT_EMAILS.some(e => e.toLowerCase() === companyEmail);

    res.json({
      success: true,
      data: {
        plan: company.plan,
        subscription: subscription || null,
        messagesUsed: messagesUsed,
        messageLimit: messageLimit,
        messagesRemaining: messagesRemaining,
        messageLimitExceeded,
        trialActive,
        trialDaysRemaining,
        trialEndDate: company.trialEndDate,
        subscriptionDaysRemaining: Math.max(0, subscriptionDaysRemaining),
        subscriptionEndDate: company.subscriptionEndDate || (subscription?.endDate),
        subscriptionExpired,
        planBlocked,
        planName: subscription?.plan?.name || company.plan,
        channelsExempt,
        // Ecommerce-specific data
        planData,
        productsCount,
        ordersThisMonth,
        productLimitExceeded,
        orderLimitExceeded
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Get payment iframe config
 */
router.post('/payment/config', authenticate, async (req, res, next) => {
  try {
    const { planId } = req.body;

    const plan = await prisma.subscriptionPlan.findUnique({
      where: { id: planId }
    });

    if (!plan) {
      return res.status(404).json({
        success: false,
        error: { message: 'Plan not found' }
      });
    }

    const company = await prisma.company.findUnique({
      where: { id: req.user.companyId },
      include: { users: { where: { id: req.user.userId } } }
    });

    const user = company.users[0];

    const config = paymentService.getIframeConfig({
      amount: parseFloat(plan.price),
      currency: plan.currency,
      customer: {
        name: user?.name || company.name,
        email: user?.email || company.email,
        phone: company.phone || ''
      },
      items: [{
        name: plan.name,
        price: parseFloat(plan.price),
        quantity: 1,
        planId: plan.id
      }],
      companyId: company.id,
      planId: plan.id
    });

    res.json({ success: true, data: config });
  } catch (error) {
    next(error);
  }
});

/**
 * Create invoice and get payment options
 */
router.post('/payment/create', authenticate, async (req, res, next) => {
  try {
    const { planId } = req.body;

    const plan = await prisma.subscriptionPlan.findUnique({
      where: { id: planId }
    });

    if (!plan) {
      return res.status(404).json({
        success: false,
        error: { message: 'Plan not found' }
      });
    }

    const company = await prisma.company.findUnique({
      where: { id: req.user.companyId },
      include: { users: { where: { id: req.user.userId } } }
    });

    const user = company.users[0];
    const planPrice = parseFloat(plan.price);

    // If plan is free (price = 0), activate subscription immediately
    if (planPrice === 0) {
      // Create invoice with status PAID
      const invoice = await prisma.invoice.create({
        data: {
          companyId: company.id,
          invoiceNumber: `INV-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
          amount: 0,
          currency: plan.currency || 'EGP',
          status: 'PAID',
          paymentMethod: 'FREE',
          paidAt: new Date(),
          dueDate: new Date(),
          items: JSON.stringify([{
            name: plan.name,
            price: 0,
            quantity: 1,
            planId: plan.id
          }])
        }
      });

      // Activate subscription immediately
      await paymentService.activateSubscription(invoice);

      return res.json({
        success: true,
        data: {
          invoice: invoice,
          activated: true,
          plan: {
            id: plan.id,
            name: plan.name,
            nameAr: plan.nameAr,
            price: plan.price,
            currency: plan.currency
          }
        }
      });
    }

    // Try to create invoice with direct payment URL first
    const paymentResult = await paymentService.createInvoice({
      companyId: company.id,
      planId: plan.id,
      amount: planPrice,
      currency: plan.currency || 'EGP',
      customer: {
        name: user?.name || company.name,
        email: user?.email || company.email,
        phone: company.phone || '01000000000'
      },
      items: [{
        name: plan.name,
        price: planPrice,
        quantity: 1,
        planId: plan.id
      }]
    });

    // If we have a direct payment URL, return it
    if (paymentResult.paymentUrl) {
      logger.info('Direct payment URL obtained:', paymentResult.paymentUrl);
      return res.json({ 
        success: true, 
        data: {
          invoice: paymentResult.invoice,
          paymentUrl: paymentResult.paymentUrl,
          plan: {
            id: plan.id,
            name: plan.name,
            nameAr: plan.nameAr,
            price: plan.price,
            currency: plan.currency
          }
        }
      });
    }

    // Fallback to IFrame
    const iframeConfig = paymentResult.iframeConfig || paymentService.getIframeConfig({
      amount: parseFloat(plan.price),
      currency: plan.currency || 'EGP',
      customer: {
        name: user?.name || company.name,
        email: user?.email || company.email,
        phone: company.phone || '01000000000'
      },
      items: [{
        name: plan.name,
        price: parseFloat(plan.price),
        quantity: 1,
        planId: plan.id
      }],
      companyId: company.id,
      planId: plan.id,
      redirectUrls: {
        // Add payment_status and invoice_number for immediate verification
        success: `${process.env.FRONTEND_URL || 'https://workflow.anmka.com'}/chatbot/dashboard/subscriptions?status=success&invoice=${paymentResult.invoice.id}&invoice_number=${encodeURIComponent(paymentResult.invoice.invoiceNumber)}&payment_status=paid`,
        fail: `${process.env.FRONTEND_URL || 'https://workflow.anmka.com'}/chatbot/dashboard/subscriptions?status=failed&invoice=${paymentResult.invoice.id}&invoice_number=${encodeURIComponent(paymentResult.invoice.invoiceNumber)}&payment_status=failed`,
        pending: `${process.env.FRONTEND_URL || 'https://workflow.anmka.com'}/chatbot/dashboard/subscriptions?status=pending&invoice=${paymentResult.invoice.id}&invoice_number=${encodeURIComponent(paymentResult.invoice.invoiceNumber)}&payment_status=pending`
      }
    });

    // Ensure invoice ID and invoice number are in payload for webhook (should already be there, but double-check)
    if (!iframeConfig.requestBody.payLoad.invoiceId) {
      iframeConfig.requestBody.payLoad.invoiceId = paymentResult.invoice.id;
      logger.info('Added invoiceId to IFrame payload:', paymentResult.invoice.id);
    }
    if (!iframeConfig.requestBody.payLoad.invoiceNumber) {
      iframeConfig.requestBody.payLoad.invoiceNumber = paymentResult.invoice.invoiceNumber;
      logger.info('Added invoiceNumber to IFrame payload:', paymentResult.invoice.invoiceNumber);
    }

    logger.info('IFrame config generated for invoice:', paymentResult.invoice.id);

    res.json({ 
      success: true, 
      data: {
        invoice: paymentResult.invoice,
        iframeConfig,
        plan: {
          id: plan.id,
          name: plan.name,
          nameAr: plan.nameAr,
          price: plan.price,
          currency: plan.currency
        }
      }
    });
  } catch (error) {
    logger.error('Failed to create payment:', error);
    next(error);
  }
});

/**
 * GET /api/v1/subscriptions/webhook/fawaterak
 * Webhook verification endpoint (for testing)
 */
router.get('/webhook/fawaterak', (req, res) => {
  res.json({
    success: true,
    message: 'Fawaterak webhook endpoint is active',
    url: `${req.protocol}://${req.get('host')}${req.originalUrl}`,
    method: 'POST',
    note: 'Fawaterak should send POST requests to this URL',
    jsonUrl: `${req.protocol}://${req.get('host')}/api/v1/subscriptions/webhook/fawaterak_json`,
    important: 'Use URL ending with _json for JSON format webhooks'
  });
});

/**
 * GET /api/v1/subscriptions/webhook/fawaterak_json
 * Webhook verification endpoint (for testing) - JSON format
 */
router.get('/webhook/fawaterak_json', (req, res) => {
  res.json({
    success: true,
    message: 'Fawaterak JSON webhook endpoint is active',
    url: `${req.protocol}://${req.get('host')}${req.originalUrl}`,
    method: 'POST',
    note: 'This endpoint receives data in JSON format'
  });
});

/**
 * Payment webhook from Fawaterak (JSON format)
 * IMPORTANT: This endpoint must be publicly accessible (no authentication)
 * URL MUST end with _json to receive data in JSON format from Fawaterak
 */
router.post('/webhook/fawaterak_json', async (req, res, next) => {
  try {
    const webhookData = req.body;
    const headers = req.headers;
    
    logger.info('🔔 Fawaterak JSON webhook received:', {
      body: JSON.stringify(webhookData, null, 2),
      headers: {
        'content-type': headers['content-type'],
        'user-agent': headers['user-agent'],
        'x-forwarded-for': headers['x-forwarded-for']
      },
      ip: req.ip || req.connection.remoteAddress
    });
    
    // Respond immediately to Fawaterak (within 5 seconds)
    res.status(200).json({ success: true, message: 'Webhook received' });
    
    // Process webhook asynchronously with retry logic
    paymentService.processWebhook(webhookData)
      .then(result => {
        if (result.success) {
          logger.info('✅ Webhook processed successfully:', {
            invoiceId: result.invoiceId,
            status: result.status,
            updated: result.updated
          });
        } else {
          logger.warn('⚠️ Webhook processing returned failure:', result);
        }
      })
      .catch(error => {
        logger.error('❌ Webhook processing error:', {
          error: error.message,
          stack: error.stack,
          webhookData: webhookData
        });
        
        // Try to find invoice by other means and retry
        const invoiceId = webhookData.invoice_id || webhookData.invoiceId;
        const payloadData = webhookData.payLoad || webhookData.pay_load || webhookData.payload || {};
        
        if (invoiceId || payloadData.invoiceId || payloadData.companyId) {
          logger.info('🔄 Attempting to retry webhook processing...');
          // Retry once after 2 seconds
          setTimeout(() => {
            paymentService.processWebhook(webhookData)
              .then(retryResult => {
                logger.info('✅ Webhook retry result:', retryResult);
              })
              .catch(retryError => {
                logger.error('❌ Webhook retry also failed:', retryError.message);
              });
          }, 2000);
        }
      });
  } catch (error) {
    logger.error('❌ Fawaterak JSON webhook error:', error);
    // Still respond 200 to prevent Fawaterak from retrying
    res.status(200).json({ success: false, error: error.message });
  }
});

/**
 * Payment webhook from Fawaterak (Legacy format - fallback)
 * IMPORTANT: This endpoint must be publicly accessible (no authentication)
 */
router.post('/webhook/fawaterak', async (req, res, next) => {
  try {
    const webhookData = req.body;
    const headers = req.headers;
    
    logger.info('🔔 Fawaterak webhook received:', {
      body: JSON.stringify(webhookData, null, 2),
      headers: {
        'content-type': headers['content-type'],
        'user-agent': headers['user-agent'],
        'x-forwarded-for': headers['x-forwarded-for']
      },
      ip: req.ip || req.connection.remoteAddress
    });
    
    // Respond immediately to Fawaterak (within 5 seconds)
    res.status(200).json({ success: true, message: 'Webhook received' });
    
    // Process webhook asynchronously with retry logic
    paymentService.processWebhook(webhookData)
      .then(result => {
        if (result.success) {
          logger.info('✅ Webhook processed successfully:', {
            invoiceId: result.invoiceId,
            status: result.status,
            updated: result.updated
          });
        } else {
          logger.warn('⚠️ Webhook processing returned failure:', result);
        }
      })
      .catch(error => {
        logger.error('❌ Webhook processing error:', {
          error: error.message,
          stack: error.stack,
          webhookData: webhookData
        });
        
        // Try to find invoice by other means and retry
        const invoiceId = webhookData.invoice_id || webhookData.invoiceId;
        const payloadData = webhookData.payLoad || webhookData.pay_load || webhookData.payload || {};
        
        if (invoiceId || payloadData.invoiceId || payloadData.companyId) {
          logger.info('🔄 Attempting to retry webhook processing...');
          // Retry once after 2 seconds
          setTimeout(() => {
            paymentService.processWebhook(webhookData)
              .then(retryResult => {
                logger.info('✅ Webhook retry result:', retryResult);
              })
              .catch(retryError => {
                logger.error('❌ Webhook retry also failed:', retryError.message);
              });
          }, 2000);
        }
      });
  } catch (error) {
    logger.error('❌ Fawaterak webhook error:', error);
    // Still respond 200 to prevent Fawaterak from retrying
    res.status(200).json({ success: false, error: error.message });
  }
});

/**
 * Verify payment status (for callback URLs)
 * This is called when user returns from Fawaterak payment page
 * CRITICAL: This ensures immediate activation for new users
 * 
 * Supports multiple invoice lookup methods:
 * 1. Internal invoice ID (from URL param :invoiceId or query param 'invoice')
 * 2. Fawaterak invoice ID (from query param invoice_id or fawaterak_id)
 * 3. Invoice number (if provided)
 * 
 * Route: GET /api/v1/subscriptions/payment/verify/:invoiceId?
 * Query params: invoice, invoice_id, fawaterak_id, payment_status, status, invoice_number
 * 
 * NO AUTHENTICATION REQUIRED - This endpoint must be publicly accessible
 * for immediate payment verification when user returns from Fawaterak
 */
router.get('/payment/verify/:invoiceId?', async (req, res, next) => {
  try {
    const { invoiceId: invoiceIdParam } = req.params;
    const { invoice: invoiceQueryParam, fawaterak_id, payment_status, status, invoice_id, invoice_number } = req.query; // Get params from Fawaterak redirect
    // invoice_id is the Fawaterak invoice ID (from URL param)
    const fawaterakInvoiceId = fawaterak_id || invoice_id;
    // invoiceId can come from URL param or query param 'invoice'
    const invoiceId = invoiceIdParam || invoiceQueryParam;
    
    logger.info(`🔍 Payment verification requested`, {
      invoiceId,
      invoiceIdParam,
      invoiceQuery: invoiceQueryParam,
      fawaterak_id,
      invoice_id,
      invoice_number,
      payment_status,
      status,
      hasAuth: !!req.user
    });
    
    let invoiceRecord = null;

    // Try multiple lookup methods
    if (invoiceId) {
      // Method 1: Find by internal invoice ID (from URL param or query param 'invoice')
      invoiceRecord = await prisma.invoice.findUnique({
        where: { id: invoiceId }
      });
    }

    // Method 2: Find by Fawaterak invoice ID (paymentId field)
    if (!invoiceRecord && fawaterakInvoiceId) {
      logger.info(`Trying to find invoice by Fawaterak ID ${fawaterakInvoiceId}`);
      invoiceRecord = await prisma.invoice.findFirst({
        where: { 
          paymentId: fawaterakInvoiceId.toString()
        }
      });
    }

    // Method 3: Find by invoice number (from query param or invoice_id if it looks like invoice number)
    const possibleInvoiceNumber = invoice_number || (invoice_id && invoice_id.startsWith('INV-') ? invoice_id : null);
    if (!invoiceRecord && possibleInvoiceNumber) {
      logger.info(`Trying to find invoice by invoice number ${possibleInvoiceNumber}`);
      invoiceRecord = await prisma.invoice.findFirst({
        where: {
          invoiceNumber: possibleInvoiceNumber
        }
      });
    }

    // Method 4: Find most recent pending invoice for this company (last resort, only if authenticated)
    if (!invoiceRecord && req.user?.companyId) {
      logger.info(`Trying to find most recent pending invoice for company ${req.user.companyId}`);
      invoiceRecord = await prisma.invoice.findFirst({
        where: {
          companyId: req.user.companyId,
          status: 'PENDING'
        },
        orderBy: { createdAt: 'desc' }
      });
    }

    if (!invoiceRecord) {
      logger.warn(`Invoice not found with any method`, {
        invoiceId,
        invoiceIdParam,
        invoiceQuery: invoiceQueryParam,
        fawaterakInvoiceId,
        invoice_number
      });
      return res.status(404).json({
        success: false,
        error: { message: 'Invoice not found' }
      });
    }

    // Verify company ownership only if authenticated
    if (req.user && invoiceRecord.companyId !== req.user.companyId) {
      return res.status(403).json({
        success: false,
        error: { message: 'Unauthorized' }
      });
    }

    // Update paymentId if we have Fawaterak invoice ID and invoice doesn't have it
    if (fawaterakInvoiceId && !invoiceRecord.paymentId) {
      logger.info(`Updating invoice ${invoiceRecord.id} with Fawaterak payment ID ${fawaterakInvoiceId}`);
      await prisma.invoice.update({
        where: { id: invoiceRecord.id },
        data: { paymentId: fawaterakInvoiceId.toString() }
      });
      invoiceRecord.paymentId = fawaterakInvoiceId.toString();
    }

    // Use invoiceRecord for the rest of the function
    const invoice = invoiceRecord;

    // CRITICAL: Always verify with Fawaterak API if we have the Fawaterak invoice ID
    // This ensures secure payment verification even if redirect says "paid"
    if (fawaterakInvoiceId && invoice.status === 'PENDING') {
      try {
        logger.info(`🔐 Verifying payment status with Fawaterak API for invoice ${invoice.id} (Fawaterak ID: ${fawaterakInvoiceId})`);
        const verification = await paymentService.verifyPaymentStatus(fawaterakInvoiceId);
        
        if (verification.success) {
          const verifiedStatus = verification.paymentStatus?.toLowerCase();
          logger.info(`Fawaterak API verification result: ${verifiedStatus}`);
          
          if (verifiedStatus === 'paid' || verifiedStatus === 'success' || verifiedStatus === 'completed') {
            // Payment verified by Fawaterak API - process immediately
            logger.info(`✅ Payment verified as PAID by Fawaterak API for invoice ${invoice.id}`);
            
            await prisma.invoice.update({
              where: { id: invoice.id },
              data: {
                status: 'PAID',
                paidAt: new Date(),
                paymentId: fawaterakInvoiceId.toString(),
                paymentMethod: verification.paymentMethod || invoice.paymentMethod || 'card'
              }
            });
            
            // Activate subscription
            const updatedInvoice = await prisma.invoice.findUnique({
              where: { id: invoice.id }
            });
            
            try {
              const existingSubscription = await prisma.subscription.findFirst({
                where: {
                  companyId: invoice.companyId,
                  status: 'ACTIVE'
                }
              });
              
              if (!existingSubscription) {
                logger.info(`Activating subscription for invoice ${invoice.id}...`);
                await paymentService.activateSubscription(updatedInvoice);
                logger.info(`✅ Subscription activated successfully for invoice ${invoice.id}`);
              } else {
                logger.info(`Active subscription already exists for company ${invoice.companyId}`);
              }
            } catch (activationError) {
              logger.error(`❌ Failed to activate subscription for invoice ${invoice.id}:`, activationError);
            }
            
            // Create success notification
            try {
              await prisma.notification.create({
                data: {
                  companyId: invoice.companyId,
                  type: 'PAYMENT_SUCCESS',
                  title: 'Payment Successful',
                  titleAr: 'تم الدفع بنجاح',
                  message: 'Your payment has been verified and subscription activated.',
                  messageAr: 'تم التحقق من الدفع وتفعيل الاشتراك.',
                  actionUrl: '/dashboard/subscriptions',
                  actionText: 'View Subscription',
                  actionTextAr: 'عرض الاشتراك'
                }
              });
            } catch (notifError) {
              logger.error(`Failed to create notification:`, notifError);
            }
            
            const finalInvoice = await prisma.invoice.findUnique({
              where: { id: invoice.id }
            });
            
            return res.json({
              success: true,
              data: {
                id: finalInvoice.id,
                status: finalInvoice.status,
                amount: finalInvoice.amount,
                currency: finalInvoice.currency,
                paidAt: finalInvoice.paidAt,
                verified: true,
                updated: true,
                message: `Payment verified with Fawaterak API and subscription activated`
              }
            });
          } else {
            logger.info(`Payment status from Fawaterak API: ${verifiedStatus} (not paid yet)`);
          }
        } else {
          logger.warn(`Fawaterak API verification failed: ${verification.message}`);
        }
      } catch (verifyError) {
        logger.error(`Failed to verify payment with Fawaterak API:`, verifyError);
        // Continue to process redirect status as fallback
      }
    }

    // CRITICAL: If we have payment_status=paid or status=success from redirect, process immediately
    // This ensures instant payment confirmation when user returns from Fawaterak
    // (Only if API verification didn't already process it)
    if (payment_status === 'paid' || status === 'success' || (payment_status && payment_status.toLowerCase() === 'paid')) {
      logger.info(`🚀 IMMEDIATE PAYMENT PROCESSING: Redirect indicates payment success for invoice ${invoice.id}`);
      
      // Update invoice to PAID immediately
      if (invoice.status !== 'PAID') {
        logger.info(`Updating invoice ${invoice.id} from ${invoice.status} to PAID immediately`);
        
        await prisma.invoice.update({
          where: { id: invoice.id },
          data: {
            status: 'PAID',
            paidAt: new Date(),
            paymentId: fawaterakInvoiceId || invoice.paymentId || invoice.id
          }
        });
        
        // Create success notification immediately
        try {
          await prisma.notification.create({
            data: {
              companyId: invoice.companyId,
              type: 'PAYMENT_SUCCESS',
              title: 'Payment Successful',
              titleAr: 'تم الدفع بنجاح',
              message: 'Your payment has been processed successfully. Subscription is being activated.',
              messageAr: 'تم معالجة الدفع بنجاح. جاري تفعيل الاشتراك...',
              actionUrl: '/dashboard/subscriptions',
              actionText: 'View Subscription',
              actionTextAr: 'عرض الاشتراك'
            }
          });
          logger.info(`✅ Payment success notification created for invoice ${invoice.id}`);
        } catch (notifError) {
          logger.error(`Failed to create notification for invoice ${invoice.id}:`, notifError);
        }
        
        // Activate subscription immediately
        try {
          const updatedInvoice = await prisma.invoice.findUnique({
            where: { id: invoice.id }
          });
          
          // Check if subscription already exists
          const existingSubscription = await prisma.subscription.findFirst({
            where: {
              companyId: invoice.companyId,
              status: 'ACTIVE'
            }
          });
          
          // If no active subscription, activate it
          if (!existingSubscription) {
            logger.info(`Activating subscription immediately for invoice ${invoice.id}...`);
            await paymentService.activateSubscription(updatedInvoice);
            logger.info(`✅ Subscription activated successfully for invoice ${invoice.id}`);
          } else {
            logger.info(`Active subscription already exists for company ${invoice.companyId}`);
          }
        } catch (activationError) {
          logger.error(`❌ Failed to activate subscription for invoice ${invoice.id}:`, activationError);
          // Don't fail the request, invoice is already marked as paid
        }
      } else {
        logger.info(`Invoice ${invoice.id} is already PAID, checking subscription...`);
        
        // Even if invoice is already PAID, ensure subscription is activated
        try {
          const existingSubscription = await prisma.subscription.findFirst({
            where: {
              companyId: invoice.companyId,
              status: 'ACTIVE'
            }
          });
          
          if (!existingSubscription) {
            logger.info(`Invoice is PAID but no active subscription found, activating...`);
            const updatedInvoice = await prisma.invoice.findUnique({
              where: { id: invoice.id }
            });
            await paymentService.activateSubscription(updatedInvoice);
            logger.info(`✅ Subscription activated for invoice ${invoice.id}`);
          }
        } catch (activationError) {
          logger.error(`Failed to activate subscription for invoice ${invoice.id}:`, activationError);
        }
      }
      
      // Return updated invoice
      const finalInvoice = await prisma.invoice.findUnique({
        where: { id: invoice.id }
      });
      
      logger.info(`✅ Invoice ${invoice.id} processed immediately from redirect, status: ${finalInvoice.status}`);
      
      return res.json({
        success: true,
        data: {
          id: finalInvoice.id,
          status: finalInvoice.status,
          amount: finalInvoice.amount,
          currency: finalInvoice.currency,
          paidAt: finalInvoice.paidAt,
          verified: true,
          updated: true,
          message: `Payment confirmed and subscription activated`
        }
      });
    }
    
    // If we have other payment status indicators, try webhook processing
    if (payment_status || status || fawaterakInvoiceId) {
      logger.info(`Processing payment status from Fawaterak redirect for invoice ${invoice.id}`);
      
      const webhookData = {
        invoice_id: fawaterakInvoiceId || invoice.paymentId,
        invoiceId: fawaterakInvoiceId || invoice.paymentId,
        payment_status: payment_status || status,
        status: payment_status || status,
        paymentStatus: payment_status || status,
        payLoad: {
          invoiceId: invoice.id,
          companyId: invoice.companyId
        }
      };

      try {
        const result = await paymentService.processWebhook(webhookData);
        
        if (result.success) {
          const updatedInvoice = await prisma.invoice.findUnique({
            where: { id: invoice.id }
          });
          
          // If payment is successful but subscription not activated, try to activate it
          if (updatedInvoice.status === 'PAID') {
            try {
              // Check if subscription already exists
              const existingSubscription = await prisma.subscription.findFirst({
                where: {
                  companyId: invoice.companyId,
                  status: 'ACTIVE'
                }
              });
              
              // If no active subscription, activate it
              if (!existingSubscription) {
                logger.info(`No active subscription found for invoice ${invoice.id}, activating...`);
                await paymentService.activateSubscription(updatedInvoice);
                logger.info(`✅ Subscription activated for invoice ${invoice.id}`);
              }
            } catch (activationError) {
              logger.error(`Failed to activate subscription for invoice ${invoice.id}:`, activationError);
              // Don't fail the request, just log the error
            }
          }
          
          logger.info(`✅ Invoice ${invoice.id} processed from redirect verification, status: ${updatedInvoice.status}`);
          
          return res.json({
            success: true,
            data: {
              id: updatedInvoice.id,
              status: updatedInvoice.status,
              amount: updatedInvoice.amount,
              currency: updatedInvoice.currency,
              paidAt: updatedInvoice.paidAt,
              verified: true,
              updated: result.updated || false,
              message: `Payment status verified${result.updated ? ' and updated' : ''} to ${updatedInvoice.status}`
            }
          });
        } else {
          logger.warn(`Webhook processing returned failure for invoice ${invoice.id}:`, result.message);
        }
      } catch (webhookError) {
        logger.error('Failed to process webhook from redirect:', webhookError);
        // Continue to try API verification as fallback
      }
    }

    // If invoice has paymentId and status is PENDING, verify with Fawaterak API
    if (invoice.paymentId && invoice.status === 'PENDING') {
      try {
        logger.info(`Verifying payment status from Fawaterak API for invoice ${invoice.id}`);
        const verification = await paymentService.verifyPaymentStatus(invoice.paymentId);
        
        if (verification.success) {
          const verifiedStatus = verification.paymentStatus?.toLowerCase();
          let newStatus = invoice.status;
          
          if (verifiedStatus === 'paid' || verifiedStatus === 'success' || verifiedStatus === 'completed') {
            newStatus = 'PAID';
          } else if (verifiedStatus === 'failed' || verifiedStatus === 'declined' || verifiedStatus === 'cancelled') {
            newStatus = 'FAILED';
          }

          // Update invoice if status changed
          if (newStatus !== invoice.status) {
            await prisma.invoice.update({
              where: { id: invoice.id },
              data: {
                status: newStatus,
                paidAt: newStatus === 'PAID' ? new Date() : null
              }
            });

            // If paid, activate subscription
            if (newStatus === 'PAID') {
              const updatedInvoice = await prisma.invoice.findUnique({
                where: { id: invoice.id }
              });
              await paymentService.activateSubscription(updatedInvoice);
            }

            logger.info(`Invoice ${invoice.id} status updated from ${invoice.status} to ${newStatus} after API verification`);
            
            return res.json({
              success: true,
              data: {
                id: invoice.id,
                status: newStatus,
                amount: invoice.amount,
                currency: invoice.currency,
                paidAt: newStatus === 'PAID' ? new Date() : null,
                verified: true,
                message: `Payment status verified and updated to ${newStatus}`
              }
            });
          }
        }
      } catch (verifyError) {
        logger.error('Failed to verify payment from Fawaterak API:', verifyError);
        // If API fails but we're coming from success redirect, assume paid
        if (req.query.status === 'success' || req.query.payment_status === 'paid') {
          logger.info(`Assuming payment successful based on redirect status for invoice ${invoice.id}`);
          
          const webhookData = {
            invoice_id: fawaterakInvoiceId || invoice.paymentId || invoice.id,
            invoiceId: fawaterakInvoiceId || invoice.paymentId || invoice.id,
            payment_status: 'paid',
            status: 'paid',
            paymentStatus: 'paid',
            payLoad: {
              invoiceId: invoice.id,
              companyId: invoice.companyId
            }
          };

          const result = await paymentService.processWebhook(webhookData);
          
          if (result.success) {
            const updatedInvoice = await prisma.invoice.findUnique({
              where: { id: invoice.id }
            });
            
            // Ensure subscription is activated if payment is successful
            if (updatedInvoice.status === 'PAID') {
              try {
                const existingSubscription = await prisma.subscription.findFirst({
                  where: {
                    companyId: invoice.companyId,
                    status: 'ACTIVE'
                  }
                });
                
                if (!existingSubscription) {
                  logger.info(`No active subscription found for invoice ${invoice.id}, activating...`);
                  await paymentService.activateSubscription(updatedInvoice);
                  logger.info(`✅ Subscription activated for invoice ${invoice.id}`);
                }
              } catch (activationError) {
                logger.error(`Failed to activate subscription for invoice ${invoice.id}:`, activationError);
              }
            }
            
            return res.json({
              success: true,
              data: {
                id: updatedInvoice.id,
                status: updatedInvoice.status,
                amount: updatedInvoice.amount,
                currency: updatedInvoice.currency,
                paidAt: updatedInvoice.paidAt,
                verified: true,
                updated: result.updated || false,
                message: `Payment confirmed from redirect`
              }
            });
          }
        }
      }
    }

    res.json({
      success: true,
      data: {
        id: invoice.id,
        status: invoice.status,
        amount: invoice.amount,
        currency: invoice.currency,
        paidAt: invoice.paidAt
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Manual payment confirmation (for admin or testing)
 */
router.post('/payment/confirm/:invoiceId', authenticate, async (req, res, next) => {
  try {
    if (req.user.role !== 'SUPER_ADMIN') {
      return res.status(403).json({
        success: false,
        error: { message: 'Unauthorized' }
      });
    }

    const { invoiceId } = req.params;
    
    const invoice = await prisma.invoice.findUnique({
      where: { id: invoiceId }
    });

    if (!invoice) {
      return res.status(404).json({
        success: false,
        error: { message: 'Invoice not found' }
      });
    }

    // Update invoice to paid
    await prisma.invoice.update({
      where: { id: invoiceId },
      data: {
        status: 'PAID',
        paidAt: new Date(),
        paymentMethod: 'manual'
      }
    });

    // Activate subscription
    await paymentService.activateSubscription(invoice);

    res.json({
      success: true,
      message: 'Payment confirmed and subscription activated'
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Get invoices
 */
router.get('/invoices', authenticate, async (req, res, next) => {
  try {
    const invoices = await prisma.invoice.findMany({
      where: { companyId: req.user.companyId },
      orderBy: { createdAt: 'desc' },
      take: 20
    });

    res.json({ success: true, data: invoices });
  } catch (error) {
    next(error);
  }
});

/**
 * Get subscription history
 */
router.get('/history', authenticate, async (req, res, next) => {
  try {
    const subscriptions = await prisma.subscription.findMany({
      where: { companyId: req.user.companyId },
      include: { plan: true },
      orderBy: { createdAt: 'desc' }
    });

    res.json({ success: true, data: subscriptions });
  } catch (error) {
    next(error);
  }
});

/**
 * Cancel subscription
 */
router.post('/cancel', authenticate, async (req, res, next) => {
  try {
    const { reason } = req.body;

    const subscription = await prisma.subscription.findFirst({
      where: {
        companyId: req.user.companyId,
        status: 'ACTIVE'
      }
    });

    if (!subscription) {
      return res.status(404).json({
        success: false,
        error: { message: 'No active subscription found' }
      });
    }

    await prisma.subscription.update({
      where: { id: subscription.id },
      data: {
        autoRenew: false,
        cancelledAt: new Date(),
        cancelReason: reason
      }
    });

    res.json({
      success: true,
      message: 'Subscription will not renew at the end of the billing period'
    });
  } catch (error) {
    next(error);
  }
});

// ========== Admin Routes ==========

/**
 * Admin: Get all subscriptions
 */
router.get('/admin/all', authenticate, async (req, res, next) => {
  try {
    if (req.user.role !== 'SUPER_ADMIN') {
      return res.status(403).json({
        success: false,
        error: { message: 'Unauthorized' }
      });
    }

    const { page = 1, limit = 20, status } = req.query;

    const where = status ? { status } : {};

    const [subscriptions, total] = await Promise.all([
      prisma.subscription.findMany({
        where,
        include: {
          company: { select: { id: true, name: true, email: true } },
          plan: true
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: parseInt(limit)
      }),
      prisma.subscription.count({ where })
    ]);

    res.json({
      success: true,
      data: subscriptions,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        totalPages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Admin: Update company subscription
 */
router.put('/admin/:companyId', authenticate, async (req, res, next) => {
  try {
    if (req.user.role !== 'SUPER_ADMIN') {
      return res.status(403).json({
        success: false,
        error: { message: 'Unauthorized' }
      });
    }

    const { companyId } = req.params;
    const { planId, messageLimit, resetMessages } = req.body;

    const company = await prisma.company.findUnique({
      where: { id: companyId }
    });

    if (!company) {
      return res.status(404).json({
        success: false,
        error: { message: 'Company not found' }
      });
    }

    const updateData = {};

    if (planId) {
      const plan = await prisma.subscriptionPlan.findUnique({
        where: { id: planId }
      });

      if (plan) {
        let planType = 'BASIC';
        if (plan.name.toLowerCase().includes('pro')) planType = 'PRO';
        if (plan.name.toLowerCase().includes('enterprise')) planType = 'ENTERPRISE';
        
        updateData.plan = planType;
        updateData.messageLimit = plan.messageLimit;

        // Create subscription
        const endDate = new Date();
        endDate.setFullYear(endDate.getFullYear() + 1);

        await prisma.subscription.create({
          data: {
            companyId,
            planId: plan.id,
            status: 'ACTIVE',
            startDate: new Date(),
            endDate,
            amount: plan.price,
            currency: plan.currency
          }
        });

        updateData.subscriptionStartDate = new Date();
        updateData.subscriptionEndDate = endDate;
      }
    }

    if (messageLimit !== undefined) {
      updateData.messageLimit = parseInt(messageLimit);
    }

    if (resetMessages) {
      updateData.messagesUsed = 0;
    }

    const updated = await prisma.company.update({
      where: { id: companyId },
      data: updateData
    });

    res.json({ success: true, data: updated });
  } catch (error) {
    next(error);
  }
});

/**
 * Admin: Get all subscription plans
 */
router.get('/admin/plans', authenticate, async (req, res, next) => {
  try {
    if (req.user.role !== 'SUPER_ADMIN') {
      return res.status(403).json({
        success: false,
        error: { message: 'Unauthorized' }
      });
    }

    // Get all plans (including inactive) for admin management
    const plans = await prisma.subscriptionPlan.findMany({
      orderBy: { sortOrder: 'asc' }
    });

    res.json({ success: true, data: plans });
  } catch (error) {
    next(error);
  }
});

/**
 * Admin: Create/Update subscription plan
 */
router.post('/admin/plans', authenticate, async (req, res, next) => {
  try {
    if (req.user.role !== 'SUPER_ADMIN') {
      return res.status(403).json({
        success: false,
        error: { message: 'Unauthorized' }
      });
    }

    const { id, ...planData } = req.body;

    // Parse numeric fields
    if (planData.price) planData.price = parseFloat(planData.price);
    if (planData.messageLimit) planData.messageLimit = parseInt(planData.messageLimit);
    if (planData.sortOrder) planData.sortOrder = parseInt(planData.sortOrder);
    if (planData.discount) planData.discount = parseFloat(planData.discount);
    if (planData.productLimit !== undefined) planData.productLimit = planData.productLimit === null || planData.productLimit === '' ? null : parseInt(planData.productLimit);
    if (planData.orderLimit !== undefined) planData.orderLimit = planData.orderLimit === null || planData.orderLimit === '' ? null : parseInt(planData.orderLimit);
    if (planData.trialDays !== undefined) planData.trialDays = planData.trialDays === null || planData.trialDays === '' ? null : parseInt(planData.trialDays);

    let plan;
    if (id) {
      plan = await prisma.subscriptionPlan.update({
        where: { id },
        data: planData
      });
    } else {
      plan = await prisma.subscriptionPlan.create({
        data: planData
      });
    }

    res.json({ success: true, data: plan });
  } catch (error) {
    next(error);
  }
});

// Fields allowed for subscription plan update (excludes id, createdAt, updatedAt, subscriptions)
const SUBSCRIPTION_PLAN_UPDATE_FIELDS = [
  'name', 'nameAr', 'description', 'descriptionAr', 'price', 'currency', 'billingCycle',
  'messageLimit', 'features', 'whatsappEnabled', 'facebookEnabled', 'webChatEnabled', 'apiEnabled',
  'basicDashboard', 'advancedDashboard', 'basicTraining', 'unlimitedTraining', 'customModelTuning',
  'webhooksEnabled', 'woocommerceEnabled', 'adminRoles', 'multiAgents', 'slaSupport', 'advancedAI',
  'ecommerceEnabled', 'allowedUserTypes', 'supportLevel', 'isActive', 'sortOrder', 'discount',
  'isPopular', 'originalPrice', 'productLimit', 'orderLimit', 'trialDays'
];

/**
 * Admin: Update subscription plan
 */
router.put('/admin/plans/:id', authenticate, async (req, res, next) => {
  try {
    if (req.user.role !== 'SUPER_ADMIN') {
      return res.status(403).json({
        success: false,
        error: { message: 'Unauthorized' }
      });
    }

    const { id } = req.params;
    const body = req.body;

    // Build update data from allowed fields only (avoids Prisma errors from read-only/extra fields)
    const planData = {};
    for (const key of SUBSCRIPTION_PLAN_UPDATE_FIELDS) {
      if (body[key] !== undefined) planData[key] = body[key];
    }

    // Don't send empty required strings (would cause Prisma error)
    if (planData.name !== undefined && String(planData.name).trim() === '') delete planData.name;
    if (planData.nameAr !== undefined && String(planData.nameAr).trim() === '') delete planData.nameAr;

    // Coerce text/longtext fields to string (frontend may send object or wrong type)
    if (planData.features !== undefined && planData.features !== null && typeof planData.features === 'object') {
      planData.features = JSON.stringify(planData.features);
    }
    if (planData.description !== undefined && planData.description !== null && typeof planData.description !== 'string') {
      planData.description = String(planData.description);
    }
    if (planData.descriptionAr !== undefined && planData.descriptionAr !== null && typeof planData.descriptionAr !== 'string') {
      planData.descriptionAr = String(planData.descriptionAr);
    }

    // If name is being updated, ensure it doesn't conflict with another plan
    if (planData.name != null && String(planData.name).trim() !== '') {
      const existing = await prisma.subscriptionPlan.findFirst({
        where: {
          name: String(planData.name).trim(),
          id: { not: id }
        }
      });
      if (existing) {
        return res.status(409).json({
          success: false,
          error: {
            code: 'DUPLICATE_PLAN_NAME',
            message: 'A plan with this name already exists.'
          }
        });
      }
    }

    // Parse numeric fields and validate (Prisma expects valid numbers)
    if (planData.price != null) {
      const p = parseFloat(planData.price);
      if (Number.isNaN(p) || p < 0) delete planData.price;
      else planData.price = p;
    }
    if (planData.messageLimit != null) {
      const m = parseInt(planData.messageLimit, 10);
      if (Number.isNaN(m) || m < 0) delete planData.messageLimit;
      else planData.messageLimit = m;
    }
    if (planData.sortOrder != null) {
      const s = parseInt(planData.sortOrder, 10);
      if (!Number.isNaN(s)) planData.sortOrder = s;
      else delete planData.sortOrder;
    }
    if (planData.discount != null) {
      const d = parseFloat(planData.discount);
      if (Number.isNaN(d) || d < 0) delete planData.discount;
      else planData.discount = d;
    }
    if (planData.originalPrice != null) {
      const o = parseFloat(planData.originalPrice);
      if (Number.isNaN(o) || o < 0) delete planData.originalPrice;
      else planData.originalPrice = o;
    }
    if (planData.productLimit !== undefined) planData.productLimit = planData.productLimit === null || planData.productLimit === '' ? null : parseInt(planData.productLimit);
    if (planData.orderLimit !== undefined) planData.orderLimit = planData.orderLimit === null || planData.orderLimit === '' ? null : parseInt(planData.orderLimit);
    if (planData.trialDays !== undefined) planData.trialDays = planData.trialDays === null || planData.trialDays === '' ? null : parseInt(planData.trialDays);

    // Ensure booleans
    const boolFields = ['whatsappEnabled', 'facebookEnabled', 'webChatEnabled', 'apiEnabled', 'basicDashboard', 'advancedDashboard', 'basicTraining', 'unlimitedTraining', 'customModelTuning', 'webhooksEnabled', 'woocommerceEnabled', 'adminRoles', 'multiAgents', 'slaSupport', 'advancedAI', 'ecommerceEnabled', 'isActive', 'isPopular'];
    for (const key of boolFields) {
      if (planData[key] !== undefined) planData[key] = Boolean(planData[key]);
    }

    // Validate enums (only pass if valid to avoid Prisma errors)
    const validBillingCycle = ['MONTHLY', 'YEARLY'];
    const validSupportLevel = ['EMAIL', 'VIP', 'DEDICATED'];
    if (planData.billingCycle !== undefined && !validBillingCycle.includes(String(planData.billingCycle).toUpperCase())) {
      delete planData.billingCycle;
    } else if (planData.billingCycle !== undefined) {
      planData.billingCycle = String(planData.billingCycle).toUpperCase();
    }
    if (planData.supportLevel !== undefined && !validSupportLevel.includes(String(planData.supportLevel).toUpperCase())) {
      delete planData.supportLevel;
    } else if (planData.supportLevel !== undefined) {
      planData.supportLevel = String(planData.supportLevel).toUpperCase();
    }

    const plan = await prisma.subscriptionPlan.update({
      where: { id },
      data: planData
    });

    res.json({ success: true, data: plan });
  } catch (error) {
    // Return user-friendly message for Prisma validation/update errors
    const isPrismaError = error.name === 'PrismaClientKnownRequestError' || (error.code && String(error.code).startsWith('P2'));
    const isUpdateError = error.message && error.message.includes('subscriptionPlan.update');
    if (isPrismaError || isUpdateError) {
      logger.warn('[PUT] /admin/plans/:id Prisma error:', { code: error.code, message: error.message, meta: error.meta });
      const devMessage = process.env.NODE_ENV === 'development' && error.message ? error.message : null;
      return res.status(400).json({
        success: false,
        error: {
          code: 'INVALID_PLAN_DATA',
          message: 'Invalid plan data. Please check the values (e.g. price, limits, description) and try again.',
          ...(devMessage && { detail: devMessage })
        }
      });
    }
    next(error);
  }
});

/**
 * Admin: Delete subscription plan
 */
router.delete('/admin/plans/:id', authenticate, async (req, res, next) => {
  try {
    if (req.user.role !== 'SUPER_ADMIN') {
      return res.status(403).json({
        success: false,
        error: { message: 'Unauthorized' }
      });
    }

    const { id } = req.params;

    // Prevent delete if any subscription uses this plan
    const subscriptionCount = await prisma.subscription.count({
      where: { planId: id }
    });
    if (subscriptionCount > 0) {
      return res.status(409).json({
        success: false,
        error: {
          code: 'PLAN_IN_USE',
          message: 'Cannot delete this plan because it is assigned to one or more subscriptions. Remove or reassign those subscriptions first.'
        }
      });
    }

    await prisma.subscriptionPlan.delete({
      where: { id }
    });

    res.json({ success: true, message: 'Plan deleted' });
  } catch (error) {
    next(error);
  }
});

/**
 * Admin: Toggle company active status
 */
router.post('/admin/:companyId/toggle', authenticate, async (req, res, next) => {
  try {
    if (req.user.role !== 'SUPER_ADMIN') {
      return res.status(403).json({
        success: false,
        error: { message: 'Unauthorized' }
      });
    }

    const { companyId } = req.params;

    const company = await prisma.company.findUnique({
      where: { id: companyId }
    });

    if (!company) {
      return res.status(404).json({
        success: false,
        error: { message: 'Company not found' }
      });
    }

    const updated = await prisma.company.update({
      where: { id: companyId },
      data: { isActive: !company.isActive }
    });

    res.json({ success: true, data: updated });
  } catch (error) {
    next(error);
  }
});

/**
 * Admin: End trial for a company (force subscription required)
 */
router.post('/admin/:companyId/end-trial', authenticate, async (req, res, next) => {
  try {
    if (req.user.role !== 'SUPER_ADMIN') {
      return res.status(403).json({
        success: false,
        error: { message: 'Unauthorized' }
      });
    }

    const { companyId } = req.params;

    const company = await prisma.company.findUnique({
      where: { id: companyId }
    });

    if (!company) {
      return res.status(404).json({
        success: false,
        error: { message: 'Company not found' }
      });
    }

    // End trial immediately
    const updated = await prisma.company.update({
      where: { id: companyId },
      data: {
        trialEndDate: new Date(), // Set trial end date to now
        messageLimit: 0, // Block all messages
        plan: 'TRIAL' // Keep as trial but with 0 messages
      }
    });

    // Create notification for user
    await prisma.notification.create({
      data: {
        companyId: companyId,
        type: 'TRIAL_ENDED',
        title: 'Trial Ended',
        titleAr: 'انتهت التجربة المجانية',
        message: 'Your free trial has ended. Please subscribe to continue using the service.',
        messageAr: 'انتهت تجربتك المجانية. يرجى الاشتراك للاستمرار في استخدام الخدمة.',
        actionUrl: '/dashboard/subscriptions',
        actionText: 'Subscribe Now',
        actionTextAr: 'اشترك الآن'
      }
    });

    logger.info(`Trial ended for company ${companyId} by admin ${req.user.id}`);

    res.json({ 
      success: true, 
      message: 'Trial ended successfully',
      data: updated 
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Admin: Get all companies with subscription info
 */
router.get('/admin/companies', authenticate, async (req, res, next) => {
  try {
    if (req.user.role !== 'SUPER_ADMIN') {
      return res.status(403).json({
        success: false,
        error: { message: 'Unauthorized' }
      });
    }

    const { page = 1, limit = 20, search, plan } = req.query;
    const skip = (parseInt(page) - 1) * parseInt(limit);

    const where = {};
    if (search) {
      where.OR = [
        { name: { contains: search } },
        { email: { contains: search } }
      ];
    }
    if (plan) {
      where.plan = plan;
    }

    const [companies, total] = await Promise.all([
      prisma.company.findMany({
        where,
        include: {
          users: {
            select: { id: true, name: true, email: true, phone: true }
          },
          subscriptions: {
            where: { status: 'ACTIVE' },
            include: { plan: true },
            take: 1
          }
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: parseInt(limit)
      }),
      prisma.company.count({ where })
    ]);

    res.json({
      success: true,
      data: companies,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        totalPages: Math.ceil(total / parseInt(limit))
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Admin: Fix specific invoice payment status manually
 */
router.post('/admin/fix-invoice/:invoiceNumber', authenticate, async (req, res, next) => {
  try {
    if (req.user.role !== 'SUPER_ADMIN') {
      return res.status(403).json({
        success: false,
        error: { message: 'Unauthorized' }
      });
    }

    const { invoiceNumber } = req.params;

    // Find invoice
    const invoice = await prisma.invoice.findFirst({
      where: { invoiceNumber },
      include: { company: true }
    });

    if (!invoice) {
      return res.status(404).json({
        success: false,
        error: { message: 'Invoice not found' }
      });
    }

    if (invoice.status === 'PAID') {
      return res.json({
        success: true,
        message: 'Invoice is already marked as PAID',
        data: {
          invoice: {
            id: invoice.id,
            invoiceNumber: invoice.invoiceNumber,
            status: invoice.status,
            paidAt: invoice.paidAt
          }
        }
      });
    }

    // Simulate webhook to mark as paid
    const webhookData = {
      invoice_id: invoice.paymentId || invoice.id,
      invoiceId: invoice.paymentId || invoice.id,
      payment_status: 'paid',
      status: 'paid',
      paymentStatus: 'paid',
      payment_method: invoice.paymentMethod || 'card',
      paymentMethod: invoice.paymentMethod || 'card',
      transaction_id: `TXN-${Date.now()}`,
      transactionId: `TXN-${Date.now()}`,
      payLoad: {
        invoiceId: invoice.id,
        companyId: invoice.companyId
      }
    };

    const result = await paymentService.processWebhook(webhookData);

    if (result.success) {
      const updatedInvoice = await prisma.invoice.findUnique({
        where: { id: invoice.id }
      });

      res.json({
        success: true,
        message: 'Invoice payment status updated successfully',
        data: {
          invoice: {
            id: updatedInvoice.id,
            invoiceNumber: updatedInvoice.invoiceNumber,
            status: updatedInvoice.status,
            paidAt: updatedInvoice.paidAt,
            paymentMethod: updatedInvoice.paymentMethod
          },
          webhookResult: result
        }
      });
    } else {
      res.status(400).json({
        success: false,
        error: { message: result.message || 'Failed to update invoice status' },
        data: result
      });
    }
  } catch (error) {
    next(error);
  }
});

/**
 * Admin: Sync payment status for pending invoices
 * This checks Fawaterak API for all pending invoices with paymentId
 */
router.post('/admin/sync-payments', authenticate, async (req, res, next) => {
  try {
    if (req.user.role !== 'SUPER_ADMIN') {
      return res.status(403).json({
        success: false,
        error: { message: 'Unauthorized' }
      });
    }

    const { limit = 50 } = req.body;

    // Get pending invoices with paymentId
    const pendingInvoices = await prisma.invoice.findMany({
      where: {
        status: 'PENDING',
        paymentId: { not: null }
      },
      orderBy: { createdAt: 'desc' },
      take: parseInt(limit)
    });

    logger.info(`Syncing payment status for ${pendingInvoices.length} pending invoices`);

    const results = {
      checked: 0,
      updated: 0,
      errors: 0,
      details: []
    };

    for (const invoice of pendingInvoices) {
      try {
        results.checked++;
        
        const verification = await paymentService.verifyPaymentStatus(invoice.paymentId);
        
        if (verification.success) {
          const verifiedStatus = verification.paymentStatus?.toLowerCase();
          let newStatus = invoice.status;
          
          if (verifiedStatus === 'paid' || verifiedStatus === 'success' || verifiedStatus === 'completed') {
            newStatus = 'PAID';
          } else if (verifiedStatus === 'failed' || verifiedStatus === 'declined' || verifiedStatus === 'cancelled') {
            newStatus = 'FAILED';
          }

          if (newStatus !== invoice.status) {
            await prisma.invoice.update({
              where: { id: invoice.id },
              data: {
                status: newStatus,
                paidAt: newStatus === 'PAID' ? new Date() : null
              }
            });

            // If paid, activate subscription
            if (newStatus === 'PAID') {
              const updatedInvoice = await prisma.invoice.findUnique({
                where: { id: invoice.id }
              });
              await paymentService.activateSubscription(updatedInvoice);
            }

            results.updated++;
            results.details.push({
              invoiceId: invoice.id,
              invoiceNumber: invoice.invoiceNumber,
              oldStatus: invoice.status,
              newStatus,
              paymentId: invoice.paymentId
            });

            logger.info(`Invoice ${invoice.id} synced: ${invoice.status} -> ${newStatus}`);
          }
        }
      } catch (error) {
        results.errors++;
        logger.error(`Failed to sync invoice ${invoice.id}:`, error);
        results.details.push({
          invoiceId: invoice.id,
          invoiceNumber: invoice.invoiceNumber,
          error: error.message
        });
      }
    }

    res.json({
      success: true,
      message: `Synced ${results.updated} invoices out of ${results.checked} checked`,
      data: results
    });
  } catch (error) {
    next(error);
  }
});

// ========== Bot Control Routes ==========

/**
 * Toggle bot enabled/disabled for current company
 */
router.post('/bot/toggle', authenticate, async (req, res, next) => {
  try {
    const company = await prisma.company.findUnique({
      where: { id: req.user.companyId }
    });

    if (!company) {
      return res.status(404).json({
        success: false,
        error: { message: 'Company not found' }
      });
    }

    const updated = await prisma.company.update({
      where: { id: req.user.companyId },
      data: { botEnabled: !company.botEnabled }
    });

    res.json({
      success: true,
      data: {
        botEnabled: updated.botEnabled
      },
      message: updated.botEnabled ? 'Bot enabled' : 'Bot disabled'
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Get bot status
 */
router.get('/bot/status', authenticate, async (req, res, next) => {
  try {
    const company = await prisma.company.findUnique({
      where: { id: req.user.companyId },
      select: { botEnabled: true, knowledgeBaseLimit: true }
    });

    res.json({
      success: true,
      data: company
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Admin: Toggle bot for specific company
 */
router.post('/admin/:companyId/bot/toggle', authenticate, async (req, res, next) => {
  try {
    if (req.user.role !== 'SUPER_ADMIN') {
      return res.status(403).json({
        success: false,
        error: { message: 'Unauthorized' }
      });
    }

    const { companyId } = req.params;

    const company = await prisma.company.findUnique({
      where: { id: companyId }
    });

    if (!company) {
      return res.status(404).json({
        success: false,
        error: { message: 'Company not found' }
      });
    }

    const updated = await prisma.company.update({
      where: { id: companyId },
      data: { botEnabled: !company.botEnabled }
    });

    logger.info(`Bot ${updated.botEnabled ? 'enabled' : 'disabled'} for company ${companyId} by admin ${req.user.id}`);

    res.json({
      success: true,
      data: updated,
      message: updated.botEnabled ? 'Bot enabled' : 'Bot disabled'
    });
  } catch (error) {
    next(error);
  }
});

// ========== Token & Cost Reports ==========

/**
 * Admin: Get platform token usage statistics with REAL data
 * Model pricing (per 1M tokens):
 * - gpt-4o-mini: Input $0.15, Output $0.60
 * - gpt-4o: Input $2.50, Output $10.00
 * - gpt-4-turbo: Input $10.00, Output $30.00
 * - gpt-4: Input $30.00, Output $60.00
 */
router.get('/admin/reports/tokens', authenticate, async (req, res, next) => {
  try {
    if (req.user.role !== 'SUPER_ADMIN') {
      return res.status(403).json({
        success: false,
        error: { message: 'Unauthorized' }
      });
    }

    // USD to EGP exchange rate
    const USD_TO_EGP = 49.45;
    
    // Model pricing per 1M tokens (average of input/output)
    const MODEL_PRICING = {
      'gpt-4o-mini': 0.375,      // ($0.15 + $0.60) / 2
      'gpt-4o': 6.25,            // ($2.50 + $10.00) / 2
      'gpt-4-turbo': 20.00,      // ($10.00 + $30.00) / 2
      'gpt-4-turbo-preview': 20.00,
      'gpt-4': 45.00,            // ($30.00 + $60.00) / 2
      'gpt-3.5-turbo': 1.50,     // ($0.50 + $1.50) / 2
      'default': 0.375           // Default to gpt-4o-mini pricing
    };

    const { startDate, endDate, days } = req.query;
    
    // Calculate date filter
    let dateFilter = {};
    if (days) {
      const daysAgo = new Date();
      daysAgo.setDate(daysAgo.getDate() - parseInt(days));
      daysAgo.setHours(0, 0, 0, 0);
      dateFilter.createdAt = { gte: daysAgo };
    } else if (startDate || endDate) {
      if (startDate) {
        const start = new Date(startDate);
        start.setHours(0, 0, 0, 0);
        dateFilter.createdAt = { gte: start };
      }
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        dateFilter.createdAt = { ...dateFilter.createdAt, lte: end };
      }
    }

    // Exclude companies using their own OpenAI API, inactive companies, and hidden subscriptions
    // Only count tokens for companies that use our API (no openaiApiKey or empty) and are active
    const excludeOwnApiCompanies = {
      OR: [
        { openaiApiKey: null },
        { openaiApiKey: '' },
      ],
      hideSubscriptions: { not: true },
      isActive: true, // Only include active companies (exclude deleted companies)
    };

    // Get all assistant messages with metadata for accurate cost calculation
    // EXCLUDE companies with their own API key and inactive companies
    const messages = await prisma.message.findMany({
      where: {
        role: 'ASSISTANT',
        tokens: { gt: 0 },
        ...dateFilter,
        conversation: {
          company: excludeOwnApiCompanies,
        },
      },
      select: {
        tokens: true,
        metadata: true,
        conversation: {
          select: {
            companyId: true,
            company: {
              select: { name: true, aiModel: true }
            }
          }
        }
      }
    });

    // Calculate total cost based on actual model used
    let totalTokens = 0;
    let totalCostUSD = 0;
    const companyStats = {};

    for (const msg of messages) {
      totalTokens += msg.tokens || 0;
      
      // Parse metadata to get model info
      let model = 'gpt-4o-mini';
      try {
        if (msg.metadata) {
          const meta = JSON.parse(msg.metadata);
          model = meta.model || msg.conversation?.company?.aiModel || 'gpt-4o-mini';
        }
      } catch (e) {
        model = msg.conversation?.company?.aiModel || 'gpt-4o-mini';
      }

      // Calculate cost for this message
      const pricePer1M = MODEL_PRICING[model] || MODEL_PRICING['default'];
      const msgCost = (msg.tokens / 1000000) * pricePer1M;
      totalCostUSD += msgCost;

      // Aggregate by company
      const companyId = msg.conversation?.companyId;
      const companyName = msg.conversation?.company?.name || 'Unknown';
      if (companyId) {
        if (!companyStats[companyId]) {
          companyStats[companyId] = {
            companyId,
            companyName,
            totalTokens: 0,
            messageCount: 0,
            costUSD: 0
          };
        }
        companyStats[companyId].totalTokens += msg.tokens || 0;
        companyStats[companyId].messageCount += 1;
        companyStats[companyId].costUSD += msgCost;
      }
    }

    const totalCostEGP = totalCostUSD * USD_TO_EGP;

    // Get total revenue from subscriptions (includes manually activated ones)
    // Use subscriptions as source of truth, not just invoices
    const startDateForRevenue = dateFilter.createdAt?.gte || (days ? (() => {
      const d = new Date();
      d.setDate(d.getDate() - parseInt(days));
      d.setHours(0, 0, 0, 0);
      return d;
    })() : null);

    const revenueStats = await prisma.subscription.aggregate({
      where: {
        ...(startDateForRevenue ? { createdAt: { gte: startDateForRevenue } } : {}),
        company: excludeOwnApiCompanies,
      },
      _sum: { amount: true }
    });

    const totalRevenue = parseFloat(revenueStats._sum.amount || 0);
    const netProfitEGP = totalRevenue - totalCostEGP;

    // Convert companyStats to array and sort
    const tokensPerCompany = Object.values(companyStats)
      .sort((a, b) => b.totalTokens - a.totalTokens)
      .map(c => ({
        ...c,
        costUSD: c.costUSD.toFixed(4),
        costEGP: (c.costUSD * USD_TO_EGP).toFixed(2)
      }));

    res.json({
      success: true,
      data: {
        totalTokens,
        totalMessages: messages.length,
        estimatedCostUSD: totalCostUSD.toFixed(4),
        estimatedCostEGP: totalCostEGP.toFixed(2),
        totalRevenueEGP: totalRevenue.toFixed(2),
        netProfitEGP: netProfitEGP.toFixed(2),
        exchangeRate: USD_TO_EGP,
        dateFilter: days ? `Last ${days} days` : 'All time',
        tokensPerCompany
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Admin: Get token usage per user/company
 */
router.get('/admin/reports/tokens/:companyId', authenticate, async (req, res, next) => {
  try {
    if (req.user.role !== 'SUPER_ADMIN') {
      return res.status(403).json({
        success: false,
        error: { message: 'Unauthorized' }
      });
    }

    const { companyId } = req.params;

    const company = await prisma.company.findUnique({
      where: { id: companyId },
      include: {
        users: { select: { id: true, name: true, email: true } }
      }
    });

    if (!company) {
      return res.status(404).json({
        success: false,
        error: { message: 'Company not found' }
      });
    }

    // Get token stats for this company
    const tokenStats = await prisma.message.aggregate({
      where: {
        role: 'ASSISTANT',
        conversation: { companyId }
      },
      _sum: { tokens: true },
      _count: { id: true }
    });

    // Get daily token usage
    const dailyUsage = await prisma.$queryRaw`
      SELECT 
        DATE(m.createdAt) as date,
        SUM(m.tokens) as tokens,
        COUNT(m.id) as messages
      FROM messages m
      JOIN conversations conv ON m.conversationId = conv.id
      WHERE conv.companyId = ${companyId} AND m.role = 'ASSISTANT'
      GROUP BY DATE(m.createdAt)
      ORDER BY date DESC
      LIMIT 30
    `;

    res.json({
      success: true,
      data: {
        company: {
          id: company.id,
          name: company.name,
          plan: company.plan,
          botEnabled: company.botEnabled,
          messageLimit: company.messageLimit
        },
        totalTokens: tokenStats._sum.tokens || 0,
        totalMessages: tokenStats._count.id || 0,
        dailyUsage
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Get token usage for current company
 */
router.get('/tokens/usage', authenticate, async (req, res, next) => {
  try {
    const tokenStats = await prisma.message.aggregate({
      where: {
        role: 'ASSISTANT',
        conversation: { companyId: req.user.companyId }
      },
      _sum: { tokens: true },
      _count: { id: true }
    });

    res.json({
      success: true,
      data: {
        totalTokens: tokenStats._sum.tokens || 0,
        totalMessages: tokenStats._count.id || 0
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Test subscription activation SMS (for testing)
 */
router.post('/test/sms', authenticate, async (req, res, next) => {
  try {
    const { phone, planName } = req.body;

    if (!phone) {
      return res.status(400).json({
        success: false,
        error: { message: 'Phone number is required' }
      });
    }

    const company = await prisma.company.findUnique({
      where: { id: req.user.companyId },
      include: { users: { where: { id: req.user.userId }, take: 1 } }
    });

    const userName = company?.users[0]?.name || company?.name || 'عميل';
    const testPlanName = planName || 'باقة الاختبار';

    const result = await smsService.sendSubscriptionActivatedSms(
      phone,
      userName,
      testPlanName,
      req.user.companyId
    );

    if (result.success) {
      res.json({
        success: true,
        message: 'Test SMS sent successfully',
        data: result
      });
    } else {
      res.status(400).json({
        success: false,
        error: { message: result.message || 'Failed to send SMS' },
        data: result
      });
    }
  } catch (error) {
    next(error);
  }
});

/**
 * Admin: Send test SMS to last user in system
 */
router.post('/admin/test-sms-last-user', authenticate, async (req, res, next) => {
  try {
    if (req.user.role !== 'SUPER_ADMIN') {
      return res.status(403).json({
        success: false,
        error: { message: 'Unauthorized' }
      });
    }

    const { planName } = req.body;

    // Get last user (most recently created)
    const lastUser = await prisma.user.findFirst({
      orderBy: { createdAt: 'desc' },
      include: { company: true }
    });

    if (!lastUser) {
      return res.status(404).json({
        success: false,
        error: { message: 'No users found in system' }
      });
    }

    // Get phone number (user phone or company phone)
    const phone = lastUser.phone || lastUser.company?.phone;

    if (!phone) {
      return res.status(400).json({
        success: false,
        error: { 
          message: 'Last user does not have a phone number',
          user: {
            id: lastUser.id,
            name: lastUser.name,
            email: lastUser.email
          }
        }
      });
    }

    const userName = lastUser.name || 'عميل';
    const testPlanName = planName || 'باقة الاختبار';
    const companyId = lastUser.companyId || lastUser.company?.id;

    logger.info(`Sending test SMS to last user: ${lastUser.email} (${phone})`);

    const result = await smsService.sendSubscriptionActivatedSms(
      phone,
      userName,
      testPlanName,
      companyId
    );

    if (result.success) {
      res.json({
        success: true,
        message: 'Test SMS sent successfully to last user',
        data: {
          user: {
            id: lastUser.id,
            name: lastUser.name,
            email: lastUser.email,
            phone: phone
          },
          smsResult: result
        }
      });
    } else {
      res.status(400).json({
        success: false,
        error: { message: result.message || 'Failed to send SMS' },
        data: {
          user: {
            id: lastUser.id,
            name: lastUser.name,
            email: lastUser.email,
            phone: phone
          },
          smsResult: result
        }
      });
    }
  } catch (error) {
    next(error);
  }
});

// ===========================================
// Plan Features Endpoint
// ===========================================

/**
 * GET /api/v1/subscriptions/features
 * Get current company's plan features
 */
router.get('/features', authenticate, async (req, res, next) => {
  try {
    const companyId = req.user?.companyId;
    
    if (!companyId) {
      return res.json({
        success: true,
        data: {
          plan: 'NONE',
          features: null,
          expired: true
        }
      });
    }

    // Get company with subscription
    const company = await prisma.company.findUnique({
      where: { id: companyId },
      select: {
        id: true,
        plan: true,
        trialEndDate: true,
        subscriptionEndDate: true,
        subscriptions: {
          where: { status: 'ACTIVE' },
          orderBy: { createdAt: 'desc' },
          take: 1,
          include: {
            plan: true
          }
        }
      }
    });

    if (!company) {
      return res.json({
        success: true,
        data: {
          plan: 'NONE',
          features: null,
          expired: true
        }
      });
    }

    // Check if trial or subscription is expired
    const now = new Date();
    const isTrialExpired = company.plan === 'TRIAL' && company.trialEndDate && new Date(company.trialEndDate) < now;
    const isSubscriptionExpired = company.subscriptionEndDate && new Date(company.subscriptionEndDate) < now;

    if (isTrialExpired || (company.plan !== 'TRIAL' && isSubscriptionExpired)) {
      return res.json({
        success: true,
        data: {
          expired: true,
          plan: company.plan,
          features: null
        }
      });
    }

    // Get active subscription plan features
    const activeSub = company.subscriptions[0];
    if (activeSub && activeSub.plan) {
      return res.json({
        success: true,
        data: {
          expired: false,
          plan: activeSub.plan.name,
          features: {
            whatsappEnabled: activeSub.plan.whatsappEnabled,
            facebookEnabled: activeSub.plan.facebookEnabled,
            webChatEnabled: activeSub.plan.webChatEnabled,
            apiEnabled: activeSub.plan.apiEnabled,
            advancedDashboard: activeSub.plan.advancedDashboard,
            unlimitedTraining: activeSub.plan.unlimitedTraining,
            customModelTuning: activeSub.plan.customModelTuning,
            webhooksEnabled: activeSub.plan.webhooksEnabled,
            woocommerceEnabled: activeSub.plan.woocommerceEnabled,
            adminRoles: activeSub.plan.adminRoles,
            multiAgents: activeSub.plan.multiAgents,
            slaSupport: activeSub.plan.slaSupport,
            advancedAI: activeSub.plan.advancedAI,
            ecommerceEnabled: activeSub.plan.ecommerceEnabled ?? true,
            messageLimit: activeSub.plan.messageLimit,
          }
        }
      });
    }

    // Default trial features
    res.json({
      success: true,
      data: {
        expired: false,
        plan: 'TRIAL',
        features: {
          whatsappEnabled: true,
          facebookEnabled: true,
          webChatEnabled: true,
          apiEnabled: false,
          advancedDashboard: false,
          unlimitedTraining: false,
          customModelTuning: false,
          webhooksEnabled: false,
          woocommerceEnabled: false,
          adminRoles: false,
          multiAgents: false,
          slaSupport: false,
          advancedAI: false,
          ecommerceEnabled: true, // Trial includes e-commerce
          messageLimit: 100,
        }
      }
    });
  } catch (error) {
    next(error);
  }
});

export default router;

