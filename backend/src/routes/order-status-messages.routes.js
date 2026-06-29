/**
 * ===========================================
 * Order Status Messages Routes
 * ===========================================
 * Manage custom order status messages for companies
 */

import express from 'express';
import { authenticate } from '../middleware/auth.js';
import { prisma } from '../config/database.js';
import { logger } from '../config/logger.js';
import { body, validationResult } from 'express-validator';

const router = express.Router();

/**
 * Get all order status messages for company
 */
router.get('/', authenticate, async (req, res, next) => {
  try {
    const messages = await prisma.orderStatusMessage.findMany({
      where: {
        companyId: req.user.companyId
      },
      orderBy: {
        status: 'asc'
      }
    });

    res.json({
      success: true,
      data: messages
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Get order status message by status
 */
router.get('/:status', authenticate, async (req, res, next) => {
  try {
    const { status } = req.params;

    const message = await prisma.orderStatusMessage.findUnique({
      where: {
        companyId_status: {
          companyId: req.user.companyId,
          status: status.toUpperCase()
        }
      }
    });

    if (!message) {
      return res.status(404).json({
        success: false,
        error: { message: 'Message not found' }
      });
    }

    res.json({
      success: true,
      data: message
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Create or update order status message
 */
router.post('/', authenticate, [
  body('status').isIn(['PENDING', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED']).withMessage('Invalid status'),
  body('message').notEmpty().withMessage('Message is required'),
], async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        error: { message: 'Validation failed', errors: errors.array() }
      });
    }

    const { status, message, isActive = true } = req.body;

    const statusMessage = await prisma.orderStatusMessage.upsert({
      where: {
        companyId_status: {
          companyId: req.user.companyId,
          status: status.toUpperCase()
        }
      },
      update: {
        message,
        isActive,
        updatedAt: new Date()
      },
      create: {
        companyId: req.user.companyId,
        status: status.toUpperCase(),
        message,
        isActive
      }
    });

    logger.info(`Order status message ${status} updated for company ${req.user.companyId}`);

    res.json({
      success: true,
      message: 'Order status message saved',
      data: statusMessage
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Update order status message
 */
router.put('/:id', authenticate, [
  body('message').optional().notEmpty().withMessage('Message cannot be empty'),
  body('isActive').optional().isBoolean().withMessage('isActive must be boolean'),
], async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        error: { message: 'Validation failed', errors: errors.array() }
      });
    }

    const { id } = req.params;
    const { message, isActive } = req.body;

    // Check if message belongs to company
    const existing = await prisma.orderStatusMessage.findFirst({
      where: {
        id,
        companyId: req.user.companyId
      }
    });

    if (!existing) {
      return res.status(404).json({
        success: false,
        error: { message: 'Message not found' }
      });
    }

    const updated = await prisma.orderStatusMessage.update({
      where: { id },
      data: {
        ...(message !== undefined && { message }),
        ...(isActive !== undefined && { isActive }),
        updatedAt: new Date()
      }
    });

    res.json({
      success: true,
      message: 'Order status message updated',
      data: updated
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Delete order status message
 */
router.delete('/:id', authenticate, async (req, res, next) => {
  try {
    const { id } = req.params;

    // Check if message belongs to company
    const existing = await prisma.orderStatusMessage.findFirst({
      where: {
        id,
        companyId: req.user.companyId
      }
    });

    if (!existing) {
      return res.status(404).json({
        success: false,
        error: { message: 'Message not found' }
      });
    }

    await prisma.orderStatusMessage.delete({
      where: { id }
    });

    logger.info(`Order status message ${id} deleted for company ${req.user.companyId}`);

    res.json({
      success: true,
      message: 'Order status message deleted'
    });
  } catch (error) {
    next(error);
  }
});

export default router;


