/**
 * ===========================================
 * Subscription Check Middleware
 * ===========================================
 * Checks if user has active subscription or trial
 */

import { prisma } from '../config/database.js';
import { logger } from '../config/logger.js';

/**
 * Check if company has active subscription or trial
 */
export const checkSubscription = async (req, res, next) => {
  try {
    // Skip for super admins
    if (req.user?.role === 'SUPER_ADMIN') {
      return next();
    }

    // Skip for users without company
    if (!req.user?.companyId) {
      return next();
    }

    const company = await prisma.company.findUnique({
      where: { id: req.user.companyId },
      select: {
        id: true,
        plan: true,
        trialEndDate: true,
        subscriptionEndDate: true,
        messageLimit: true,
        messagesUsed: true,
        isActive: true
      }
    });

    if (!company) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'COMPANY_NOT_FOUND',
          message: 'Company not found'
        }
      });
    }

    // Check if company is active
    if (!company.isActive) {
      return res.status(403).json({
        success: false,
        error: {
          code: 'COMPANY_INACTIVE',
          message: 'Your account has been deactivated. Please contact support.',
          messageAr: 'تم تعطيل حسابك. يرجى التواصل مع الدعم.'
        }
      });
    }

    const now = new Date();

    // Check trial status
    if (company.plan === 'TRIAL') {
      if (!company.trialEndDate || company.trialEndDate < now) {
        return res.status(402).json({
          success: false,
          error: {
            code: 'TRIAL_EXPIRED',
            message: 'Your free trial has expired. Please subscribe to continue.',
            messageAr: 'انتهت تجربتك المجانية. يرجى الاشتراك للاستمرار.',
            requiresSubscription: true,
            redirectTo: '/dashboard/subscriptions'
          }
        });
      }
    } else {
      // Check subscription status for non-trial plans
      if (company.subscriptionEndDate && company.subscriptionEndDate < now) {
        return res.status(402).json({
          success: false,
          error: {
            code: 'SUBSCRIPTION_EXPIRED',
            message: 'Your subscription has expired. Please renew to continue.',
            messageAr: 'انتهى اشتراكك. يرجى التجديد للاستمرار.',
            requiresSubscription: true,
            redirectTo: '/dashboard/subscriptions'
          }
        });
      }
    }

    // Check message limit
    if (company.messageLimit > 0 && company.messagesUsed >= company.messageLimit) {
      return res.status(402).json({
        success: false,
        error: {
          code: 'MESSAGE_LIMIT_EXCEEDED',
          message: 'You have reached your message limit. Please upgrade your plan.',
          messageAr: 'لقد وصلت إلى الحد الأقصى للرسائل. يرجى ترقية خطتك.',
          requiresSubscription: true,
          redirectTo: '/dashboard/subscriptions'
        }
      });
    }

    // Add subscription info to request
    req.subscription = {
      plan: company.plan,
      trialEndDate: company.trialEndDate,
      subscriptionEndDate: company.subscriptionEndDate,
      messageLimit: company.messageLimit,
      messagesUsed: company.messagesUsed,
      messagesRemaining: Math.max(0, company.messageLimit - company.messagesUsed)
    };

    next();
  } catch (error) {
    logger.error('Subscription check error:', error);
    next(error);
  }
};

/**
 * Check if company can send messages - COMPREHENSIVE CHECK
 */
export const checkMessageQuota = async (req, res, next) => {
  try {
    // Skip for super admins
    if (req.user?.role === 'SUPER_ADMIN') {
      return next();
    }

    if (!req.user?.companyId) {
      return next();
    }

    const company = await prisma.company.findUnique({
      where: { id: req.user.companyId },
      include: {
        subscriptions: {
          where: { status: 'ACTIVE' },
          include: { plan: true },
          take: 1,
          orderBy: { createdAt: 'desc' }
        }
      }
    });

    if (!company) {
      return res.status(404).json({
        success: false,
        error: { code: 'COMPANY_NOT_FOUND', message: 'Company not found' }
      });
    }

    // Check if company is active
    if (!company.isActive) {
      return res.status(403).json({
        success: false,
        error: {
          code: 'COMPANY_INACTIVE',
          message: 'Your account is deactivated',
          messageAr: 'تم تعطيل حسابك'
        }
      });
    }

    // Check if bot is enabled
    if (!company.botEnabled) {
      return res.status(403).json({
        success: false,
        error: {
          code: 'BOT_DISABLED',
          message: 'Bot is disabled for your account',
          messageAr: 'البوت معطل لحسابك'
        }
      });
    }

    const now = new Date();
    const activeSubscription = company.subscriptions[0];

    // Check if subscription/trial is valid
    if (company.plan === 'TRIAL') {
      if (!company.trialEndDate || company.trialEndDate < now) {
        return res.status(402).json({
          success: false,
          error: {
            code: 'TRIAL_EXPIRED',
            message: 'Your free trial has expired',
            messageAr: 'انتهت تجربتك المجانية',
            requiresSubscription: true,
            redirectTo: '/dashboard/subscriptions'
          }
        });
      }
    } else if (activeSubscription) {
      // Check subscription expiry
      const subscriptionEndDate = new Date(activeSubscription.endDate);
      if (subscriptionEndDate < now) {
        // Mark subscription as expired
        await prisma.subscription.update({
          where: { id: activeSubscription.id },
          data: { status: 'EXPIRED' }
        });

        // Create notification
        await prisma.notification.create({
          data: {
            companyId: company.id,
            type: 'SUBSCRIPTION_EXPIRED',
            title: 'Subscription Expired',
            titleAr: 'انتهى الاشتراك',
            message: 'Your subscription has expired. Please renew to continue using the service.',
            messageAr: 'انتهى اشتراكك. يرجى التجديد للاستمرار في استخدام الخدمة.',
            actionUrl: '/dashboard/subscriptions',
            actionText: 'Renew Now',
            actionTextAr: 'جدد الآن'
          }
        });

        return res.status(402).json({
          success: false,
          error: {
            code: 'SUBSCRIPTION_EXPIRED',
            message: 'Your subscription has expired',
            messageAr: 'انتهى اشتراكك',
            requiresSubscription: true,
            redirectTo: '/dashboard/subscriptions'
          }
        });
      }
    }

    // Get REAL message count from database
    const messagesUsed = await prisma.message.count({
      where: {
        role: 'ASSISTANT',
        conversation: {
          companyId: company.id
        }
      }
    });

    // Get correct message limit from subscription plan
    let messageLimit = company.messageLimit;
    if (activeSubscription && activeSubscription.plan) {
      messageLimit = activeSubscription.plan.messageLimit;
    }

    // Update company's messagesUsed and messageLimit if different
    if (messagesUsed !== company.messagesUsed || messageLimit !== company.messageLimit) {
      await prisma.company.update({
        where: { id: company.id },
        data: { messagesUsed, messageLimit }
      });
    }

    // Check if message limit exceeded
    if (messageLimit > 0 && messagesUsed >= messageLimit) {
      // Create notification if not exists recently
      const existingNotification = await prisma.notification.findFirst({
        where: {
          companyId: company.id,
          type: 'MESSAGE_LIMIT_REACHED',
          createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) }
        }
      });

      if (!existingNotification) {
        await prisma.notification.create({
          data: {
            companyId: company.id,
            type: 'MESSAGE_LIMIT_REACHED',
            title: 'Message Limit Reached',
            titleAr: 'تم استهلاك الحد الأقصى للرسائل',
            message: `You have used all ${messageLimit.toLocaleString()} messages. Please upgrade your plan to continue.`,
            messageAr: `تم استهلاك كل ${messageLimit.toLocaleString()} رسالة من باقتك. يرجى ترقية باقتك للاستمرار.`,
            actionUrl: '/dashboard/subscriptions',
            actionText: 'Upgrade Plan',
            actionTextAr: 'ترقية الباقة'
          }
        });
      }

      return res.status(402).json({
        success: false,
        error: {
          code: 'MESSAGE_LIMIT_EXCEEDED',
          message: `You have used all ${messageLimit.toLocaleString()} messages in your plan. Please upgrade to continue.`,
          messageAr: `تم استهلاك كل ${messageLimit.toLocaleString()} رسالة من باقتك. يرجى الترقية للاستمرار.`,
          requiresSubscription: true,
          redirectTo: '/dashboard/subscriptions',
          messagesUsed,
          messageLimit
        }
      });
    }

    // Warning at 80% usage
    if (messageLimit > 0 && messagesUsed >= messageLimit * 0.8) {
      const warningNotification = await prisma.notification.findFirst({
        where: {
          companyId: company.id,
          type: 'MESSAGE_LIMIT_WARNING',
          createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) }
        }
      });

      if (!warningNotification) {
        const remaining = messageLimit - messagesUsed;
        await prisma.notification.create({
          data: {
            companyId: company.id,
            type: 'MESSAGE_LIMIT_WARNING',
            title: 'Message Limit Warning',
            titleAr: 'تحذير: قاربت على استهلاك الرسائل',
            message: `You have ${remaining.toLocaleString()} messages remaining. Consider upgrading your plan.`,
            messageAr: `متبقي لديك ${remaining.toLocaleString()} رسالة فقط. فكر في ترقية باقتك.`,
            actionUrl: '/dashboard/subscriptions',
            actionText: 'Upgrade Plan',
            actionTextAr: 'ترقية الباقة'
          }
        });
      }
    }

    // Add quota info to request
    req.messageQuota = {
      messagesUsed,
      messageLimit,
      remaining: Math.max(0, messageLimit - messagesUsed),
      percentUsed: messageLimit > 0 ? Math.round((messagesUsed / messageLimit) * 100) : 0
    };

    next();
  } catch (error) {
    logger.error('Message quota check error:', error);
    next(error);
  }
};

/**
 * Increment message count
 */
export const incrementMessageCount = async (companyId) => {
  try {
    await prisma.company.update({
      where: { id: companyId },
      data: { messagesUsed: { increment: 1 } }
    });
  } catch (error) {
    logger.error('Failed to increment message count:', error);
  }
};


