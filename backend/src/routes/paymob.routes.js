/**
 * ===========================================
 * Paymob Routes
 * ===========================================
 * Handles Paymob payment webhooks and callbacks
 */

import { Router } from 'express';
import { prisma } from '../config/database.js';
import { logger } from '../config/logger.js';
import { paymobService } from '../services/paymob.service.js';

const router = Router();

/**
 * POST /api/v1/paymob/webhook/transaction-processed/:companyId
 * Transaction processed callback (webhook)
 */
router.post('/webhook/transaction-processed/:companyId', async (req, res, next) => {
  try {
    const { companyId } = req.params;
    const webhookData = req.body;
    const hmac = req.headers['x-hmac'] || req.query.hmac;

    logger.info('Paymob transaction processed webhook received', {
      companyId,
      webhookData: JSON.stringify(webhookData, null, 2),
    });

    // Initialize service with company config
    const service = await paymobService.init(companyId);

    // Process webhook asynchronously
    service
      .processWebhook(webhookData, hmac)
      .then((result) => {
        logger.info('Paymob webhook processed successfully', {
          companyId,
          result,
        });
      })
      .catch((error) => {
        logger.error('Paymob webhook processing error:', {
          companyId,
          error: error.message,
        });
      });

    // Respond immediately (within 5 seconds)
    res.status(200).json({
      success: true,
      message: 'Webhook received',
    });
  } catch (error) {
    logger.error('Paymob webhook error:', error);
    // Still respond 200 to prevent Paymob retries
    res.status(200).json({
      success: false,
      message: error.message,
    });
  }
});

/**
 * GET /api/v1/paymob/webhook/transaction-response/:companyId
 * Transaction response callback (redirection)
 */
router.get('/webhook/transaction-response/:companyId', async (req, res, next) => {
  try {
    const { companyId } = req.params;
    const queryParams = req.query;

    logger.info('Paymob transaction response callback received', {
      companyId,
      queryParams,
    });

    // Extract transaction data from query params
    const {
      success,
      pending,
      id: transactionId,
      order: orderId,
      merchant_order_id: merchantOrderId,
      amount_cents: amountCents,
      currency,
    } = queryParams;

    // Initialize service
    const service = await paymobService.init(companyId);

    // Process the response
    const webhookData = {
      obj: 'transaction',
      id: transactionId,
      amount_cents: amountCents,
      currency,
      success: success === 'true',
      pending: pending === 'true',
      order: { id: orderId },
      merchant_order_id: merchantOrderId,
    };

    await service.processWebhook(webhookData);

    // Find order to get company slug
    const order = await prisma.order.findFirst({
      where: {
        companyId: companyId,
        OR: [
          { orderNumber: merchantOrderId },
          { metadata: { contains: transactionId } },
        ],
      },
      include: {
        company: {
          select: {
            slug: true,
          },
        },
      },
    });

    // Redirect to frontend
    const frontendUrl = process.env.FRONTEND_URL || 'https://workflow.anmka.com';
    let redirectUrl;
    
    if (order && order.company && success === 'true') {
      // Redirect to order success page if payment succeeded
      redirectUrl = `${frontendUrl}/catalog/${order.company.slug}/order-success?orderId=${order.id}`;
    } else if (order && order.company) {
      // Redirect to order success page even if failed (to show error)
      redirectUrl = `${frontendUrl}/catalog/${order.company.slug}/order-success?orderId=${order.id}&payment_status=failed`;
    } else {
      // Fallback to dashboard
      const status = success === 'true' ? 'success' : 'failed';
      redirectUrl = `${frontendUrl}/dashboard/orders?paymob_status=${status}&transaction_id=${transactionId}`;
    }

    res.redirect(redirectUrl);
  } catch (error) {
    logger.error('Paymob transaction response callback error:', error);
    const frontendUrl = process.env.FRONTEND_URL || 'https://workflow.anmka.com';
    res.redirect(`${frontendUrl}/dashboard/orders?paymob_status=error`);
  }
});

/**
 * GET /api/v1/paymob/webhook/transaction-processed/:companyId
 * Webhook verification endpoint
 */
router.get('/webhook/transaction-processed/:companyId', (req, res) => {
  res.json({
    success: true,
    message: 'Paymob webhook endpoint is active',
    companyId: req.params.companyId,
    webhookUrl: `${req.protocol}://${req.get('host')}${req.originalUrl}`,
  });
});

export default router;

