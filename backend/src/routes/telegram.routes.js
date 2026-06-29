/**
 * ===========================================
 * Telegram Routes
 * ===========================================
 */

import { Router } from 'express';
import { telegramService } from '../services/telegram.service.js';
import { authenticate } from '../middleware/auth.js';
import { prisma } from '../config/database.js';
import { logger } from '../config/logger.js';
import { CHANNEL_STATUS, CHANNEL_TYPES } from '../config/constants.js';

const router = Router();

/**
 * POST /api/v1/telegram/webhook/:companyId
 * Telegram webhook endpoint (public, no auth required)
 */
router.post('/webhook/:companyId', async (req, res, next) => {
  try {
    const { companyId } = req.params;
    const update = req.body;

    // Telegram requires quick response
    res.status(200).json({ ok: true });

    // Process update asynchronously
    setImmediate(async () => {
      try {
        await telegramService.handleWebhookUpdate(companyId, update);
      } catch (error) {
        logger.error('Error processing Telegram webhook update:', error);
      }
    });
  } catch (error) {
    logger.error('Telegram webhook error:', error);
    // Still return 200 to Telegram
    res.status(200).json({ ok: true });
  }
});

/**
 * GET /api/v1/telegram/status
 * Get Telegram channel status
 */
router.get('/status', authenticate, async (req, res, next) => {
  try {
    const channel = await prisma.channel.findFirst({
      where: {
        companyId: req.user.companyId,
        type: CHANNEL_TYPES.TELEGRAM,
      },
    });

    if (!channel) {
      return res.json({
        success: true,
        data: {
          connected: false,
          status: 'DISCONNECTED',
        },
      });
    }

    res.json({
      success: true,
      data: {
        connected: channel.status === CHANNEL_STATUS.CONNECTED,
        status: channel.status,
        botUsername: channel.name,
      },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/telegram/connect
 * Connect Telegram bot
 */
router.post('/connect', authenticate, async (req, res, next) => {
  try {
    const { botToken } = req.body;

    if (!botToken) {
      return res.status(400).json({
        success: false,
        error: { message: 'Bot token is required' },
      });
    }

    // Verify bot token by getting bot info
    try {
      const botInfoUrl = `https://api.telegram.org/bot${botToken}/getMe`;
      const botInfoResponse = await fetch(botInfoUrl);
      const botInfo = await botInfoResponse.json();

      if (!botInfo.ok) {
        return res.status(400).json({
          success: false,
          error: { message: 'Invalid bot token' },
        });
      }

      const botUsername = botInfo.result.username;

      // Set webhook
      const webhookUrl = `${process.env.BACKEND_URL || 'https://workflow.anmka.com/chatbot-api'}/api/v1/telegram/webhook/${req.user.companyId}`;
      await telegramService.setWebhook(botToken, webhookUrl);

      // Create or update channel
      const channel = await prisma.channel.upsert({
        where: {
          companyId_type: {
            companyId: req.user.companyId,
            type: CHANNEL_TYPES.TELEGRAM,
          },
        },
        update: {
          accessToken: botToken,
          status: CHANNEL_STATUS.CONNECTED,
          name: botUsername,
        },
        create: {
          companyId: req.user.companyId,
          type: CHANNEL_TYPES.TELEGRAM,
          accessToken: botToken,
          status: CHANNEL_STATUS.CONNECTED,
          name: botUsername,
        },
      });

      logger.info(`Telegram bot connected for company ${req.user.companyId}`);

      res.json({
        success: true,
        message: 'Telegram bot connected successfully',
        messageAr: 'تم ربط بوت Telegram بنجاح',
        data: {
          botUsername,
          webhookUrl,
        },
      });
    } catch (error) {
      logger.error('Error connecting Telegram bot:', error);
      return res.status(400).json({
        success: false,
        error: { message: 'Failed to connect bot. Please check your bot token.' },
      });
    }
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/telegram/disconnect
 * Disconnect Telegram bot
 */
router.post('/disconnect', authenticate, async (req, res, next) => {
  try {
    const channel = await prisma.channel.findFirst({
      where: {
        companyId: req.user.companyId,
        type: CHANNEL_TYPES.TELEGRAM,
      },
    });

    if (channel) {
      // Delete webhook
      if (channel.accessToken) {
        try {
          await telegramService.setWebhook(channel.accessToken, '');
        } catch (error) {
          logger.warn('Error deleting Telegram webhook:', error);
        }
      }

      // Update channel status
      await prisma.channel.update({
        where: { id: channel.id },
        data: { status: CHANNEL_STATUS.DISCONNECTED },
      });

      logger.info(`Telegram bot disconnected for company ${req.user.companyId}`);
    }

    res.json({
      success: true,
      message: 'Telegram bot disconnected',
      messageAr: 'تم قطع الاتصال ببوت Telegram',
    });
  } catch (error) {
    next(error);
  }
});

export default router;

