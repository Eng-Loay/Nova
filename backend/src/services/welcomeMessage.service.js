/**
 * ===========================================
 * Welcome Message Service
 * ===========================================
 */

import { prisma } from '../config/database.js';
import { logger } from '../config/logger.js';
import { AppError } from '../middleware/errorHandler.js';

class WelcomeMessageService {
  /**
   * Get welcome message for company
   */
  async get(companyId) {
    let welcomeMessage = await prisma.welcomeMessage.findUnique({
      where: { companyId },
    });

    // If no welcome message exists, create a default one
    if (!welcomeMessage) {
      welcomeMessage = await prisma.welcomeMessage.create({
        data: {
          companyId,
          message: 'أهلاً بيك! 👋\n\nكيف أقدر أساعدك النهاردة؟',
          isActive: false,
        },
      });
    }

    return welcomeMessage;
  }

  /**
   * Create or update welcome message
   */
  async upsert(companyId, data, userId) {
    const welcomeMessage = await prisma.welcomeMessage.upsert({
      where: { companyId },
      update: {
        message: data.message,
        imageUrl: data.imageUrl || null,
        isActive: data.isActive !== undefined ? data.isActive : true,
      },
      create: {
        companyId,
        message: data.message,
        imageUrl: data.imageUrl || null,
        isActive: data.isActive !== undefined ? data.isActive : true,
      },
    });

    // Log activity
    await prisma.activityLog.create({
      data: {
        userId,
        companyId,
        action: 'WELCOME_MESSAGE_UPDATED',
        entity: 'welcome_message',
        entityId: welcomeMessage.id,
        details: JSON.stringify({ isActive: welcomeMessage.isActive }),
      },
    });

    logger.info(`Welcome message updated for company ${companyId}`);

    return welcomeMessage;
  }

  /**
   * Toggle active status
   */
  async toggleActive(companyId, userId) {
    const welcomeMessage = await this.get(companyId);

    const updated = await prisma.welcomeMessage.update({
      where: { id: welcomeMessage.id },
      data: { isActive: !welcomeMessage.isActive },
    });

    // Log activity
    await prisma.activityLog.create({
      data: {
        userId,
        companyId,
        action: updated.isActive ? 'WELCOME_MESSAGE_ACTIVATED' : 'WELCOME_MESSAGE_DEACTIVATED',
        entity: 'welcome_message',
        entityId: welcomeMessage.id,
      },
    });

    return updated;
  }
}

export const welcomeMessageService = new WelcomeMessageService();


