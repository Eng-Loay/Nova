/**
 * ===========================================
 * Webhook Routes
 * ===========================================
 */

import { Router } from 'express';
import crypto from 'crypto';
import { prisma } from '../config/database.js';
import { authenticate } from '../middleware/auth.js';
import { validate, idParam, body } from '../middleware/validate.js';
import { generateWebhookSecret } from '../utils/helpers.js';
import { logger } from '../config/logger.js';

const router = Router();

/**
 * GET /api/v1/webhooks
 * List webhooks
 */
router.get('/', authenticate, async (req, res, next) => {
  try {
    const webhooks = await prisma.webhook.findMany({
      where: { companyId: req.user.companyId },
      orderBy: { createdAt: 'desc' },
    });

    // Mask secrets
    const masked = webhooks.map((w) => ({
      ...w,
      secret: w.secret.substring(0, 10) + '...',
    }));

    res.json({
      success: true,
      data: masked,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/webhooks
 * Create webhook
 */
router.post('/', authenticate, [
  body('url').isURL().withMessage('Valid URL is required'),
  body('events').isArray().withMessage('Events must be an array'),
], validate, async (req, res, next) => {
  try {
    const secret = generateWebhookSecret();

    const webhook = await prisma.webhook.create({
      data: {
        companyId: req.user.companyId,
        url: req.body.url,
        events: req.body.events,
        secret,
        isActive: true,
      },
    });

    res.status(201).json({
      success: true,
      message: 'Webhook created',
      data: {
        ...webhook,
        secret, // Show full secret only on creation
      },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/v1/webhooks/:id
 * Update webhook
 */
router.put('/:id', authenticate, idParam, validate, async (req, res, next) => {
  try {
    const webhook = await prisma.webhook.findFirst({
      where: {
        id: req.params.id,
        companyId: req.user.companyId,
      },
    });

    if (!webhook) {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Webhook not found' },
      });
    }

    const updated = await prisma.webhook.update({
      where: { id: req.params.id },
      data: {
        ...(req.body.url && { url: req.body.url }),
        ...(req.body.events && { events: req.body.events }),
        ...(req.body.isActive !== undefined && { isActive: req.body.isActive }),
      },
    });

    res.json({
      success: true,
      message: 'Webhook updated',
      data: {
        ...updated,
        secret: updated.secret.substring(0, 10) + '...',
      },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/webhooks/:id/regenerate-secret
 * Regenerate webhook secret
 */
router.post('/:id/regenerate-secret', authenticate, idParam, validate, async (req, res, next) => {
  try {
    const webhook = await prisma.webhook.findFirst({
      where: {
        id: req.params.id,
        companyId: req.user.companyId,
      },
    });

    if (!webhook) {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Webhook not found' },
      });
    }

    const newSecret = generateWebhookSecret();

    await prisma.webhook.update({
      where: { id: req.params.id },
      data: { secret: newSecret },
    });

    res.json({
      success: true,
      message: 'Secret regenerated',
      data: { secret: newSecret },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/webhooks/:id/test
 * Test webhook
 */
router.post('/:id/test', authenticate, idParam, validate, async (req, res, next) => {
  try {
    const webhook = await prisma.webhook.findFirst({
      where: {
        id: req.params.id,
        companyId: req.user.companyId,
      },
    });

    if (!webhook) {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Webhook not found' },
      });
    }

    // Send test event
    const payload = {
      event: 'test',
      timestamp: new Date().toISOString(),
      data: {
        message: 'This is a test webhook event',
      },
    };

    const signature = crypto
      .createHmac('sha256', webhook.secret)
      .update(JSON.stringify(payload))
      .digest('hex');

    try {
      const response = await fetch(webhook.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Webhook-Signature': signature,
        },
        body: JSON.stringify(payload),
      });

      res.json({
        success: true,
        message: 'Test webhook sent',
        data: {
          status: response.status,
          ok: response.ok,
        },
      });
    } catch (error) {
      res.json({
        success: false,
        message: 'Webhook delivery failed',
        error: error.message,
      });
    }
  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /api/v1/webhooks/:id
 * Delete webhook
 */
router.delete('/:id', authenticate, idParam, validate, async (req, res, next) => {
  try {
    const webhook = await prisma.webhook.findFirst({
      where: {
        id: req.params.id,
        companyId: req.user.companyId,
      },
    });

    if (!webhook) {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Webhook not found' },
      });
    }

    await prisma.webhook.delete({
      where: { id: req.params.id },
    });

    res.json({
      success: true,
      message: 'Webhook deleted',
    });
  } catch (error) {
    next(error);
  }
});

// ===========================================
// Webhook Delivery Helper
// ===========================================

/**
 * Deliver webhook event to all subscribed webhooks
 */
export const deliverWebhook = async (companyId, event, data) => {
  try {
    const webhooks = await prisma.webhook.findMany({
      where: {
        companyId,
        isActive: true,
      },
    });

    for (const webhook of webhooks) {
      // Check if webhook is subscribed to this event
      const events = webhook.events;
      if (!events.includes(event) && !events.includes('*')) {
        continue;
      }

      const payload = {
        event,
        timestamp: new Date().toISOString(),
        data,
      };

      const signature = crypto
        .createHmac('sha256', webhook.secret)
        .update(JSON.stringify(payload))
        .digest('hex');

      try {
        await fetch(webhook.url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Webhook-Signature': signature,
          },
          body: JSON.stringify(payload),
        });
      } catch (error) {
        logger.error(`Webhook delivery failed for ${webhook.id}:`, error.message);
      }
    }
  } catch (error) {
    logger.error('Webhook delivery error:', error);
  }
};

export default router;








