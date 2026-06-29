/**
 * ===========================================
 * Admin Routes
 * ===========================================
 */

import { Router } from 'express';
import { prisma } from '../config/database.js';
import { authenticate, isSuperAdmin } from '../middleware/auth.js';
import { smsService } from '../services/sms.service.js';
import { emailService } from '../services/email.service.js';
import { logger } from '../config/logger.js';
import { validate, body } from '../middleware/validate.js';
import os from 'os';
import { leadsService } from '../services/leads.service.js';

const router = Router();

// ===========================================
// Notification System
// ===========================================

/**
 * POST /api/v1/admin/notifications/send
 * Send notification to users
 */
router.post('/notifications/send', authenticate, isSuperAdmin, [
  body('title').notEmpty().withMessage('Title is required'),
  body('message').notEmpty().withMessage('Message is required'),
  body('type').isIn(['internal', 'email', 'sms', 'all']).withMessage('Invalid type'),
], validate, async (req, res, next) => {
  try {
    const { title, titleAr, message, messageAr, type, userIds, broadcast } = req.body;
    
    let recipients = [];
    
    if (broadcast) {
      // Send to all active users
      recipients = await prisma.user.findMany({
        where: { isActive: true },
        select: { id: true, email: true, phone: true, name: true }
      });
    } else if (userIds && userIds.length > 0) {
      recipients = await prisma.user.findMany({
        where: { id: { in: userIds } },
        select: { id: true, email: true, phone: true, name: true }
      });
    }
    
    const results = {
      internal: 0,
      email: 0,
      sms: 0,
      failed: 0
    };
    
    for (const user of recipients) {
      try {
        // Internal notification
        if (type === 'internal' || type === 'all') {
          await prisma.adminNotification.create({
            data: {
              title,
              titleAr,
              message,
              messageAr,
              type: 'INTERNAL',
              status: 'SENT',
              recipientId: user.id,
              sentAt: new Date(),
              sentBy: req.user.id
            }
          });
          results.internal++;
        }
        
        // Email notification
        if ((type === 'email' || type === 'all') && user.email) {
          try {
            await emailService.sendEmail({
              to: user.email,
              subject: title,
              html: `
                <div dir="rtl" style="font-family: Arial, sans-serif;">
                  <h2>${title}</h2>
                  <div>${message}</div>
                  <hr/>
                  <p style="color: #666; font-size: 12px;">فريق أنمكا</p>
                </div>
              `
            });
            results.email++;
          } catch (e) {
            logger.error(`Failed to send email to ${user.email}:`, e.message);
          }
        }
        
        // SMS notification
        if ((type === 'sms' || type === 'all') && user.phone) {
          try {
            const smsResult = await smsService.sendSms({
              phone: user.phone,
              message: message,
              language: 'ar',
              type: 'admin_notification'
            });
            if (smsResult?.success) {
              results.sms++;
            }
          } catch (e) {
            logger.error(`Failed to send SMS to ${user.phone}:`, e.message);
          }
        }
      } catch (e) {
        results.failed++;
        logger.error(`Failed to send notification to user ${user.id}:`, e.message);
      }
    }
    
    res.json({
      success: true,
      message: 'Notifications sent',
      data: {
        recipients: recipients.length,
        ...results
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/admin/notifications
 * Get all admin notifications history
 */
router.get('/notifications', authenticate, isSuperAdmin, async (req, res, next) => {
  try {
    const { page = 1, limit = 20, type, status } = req.query;
    const skip = (page - 1) * limit;
    
    const where = {};
    if (type) where.type = type.toUpperCase();
    if (status) where.status = status.toUpperCase();
    
    const [notifications, total] = await prisma.$transaction([
      prisma.adminNotification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: parseInt(limit)
      }),
      prisma.adminNotification.count({ where })
    ]);
    
    res.json({
      success: true,
      data: notifications,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/admin/notifications/templates
 * Get all notification templates
 */
router.get('/notifications/templates', authenticate, isSuperAdmin, async (req, res, next) => {
  try {
    const templates = await prisma.notificationTemplate.findMany({
      orderBy: { createdAt: 'asc' }
    });
    
    res.json({
      success: true,
      data: templates
    });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/v1/admin/notifications/templates/:id
 * Update notification template
 */
router.put('/notifications/templates/:id', authenticate, isSuperAdmin, async (req, res, next) => {
  try {
    const { id } = req.params;
    const { name, nameAr, subject, subjectAr, content, contentAr, channel, isActive, isAutomatic } = req.body;
    
    const template = await prisma.notificationTemplate.update({
      where: { id },
      data: {
        name,
        nameAr,
        subject,
        subjectAr,
        content,
        contentAr,
        channel,
        isActive,
        isAutomatic
      }
    });
    
    res.json({
      success: true,
      message: 'Template updated',
      data: template
    });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/v1/admin/notifications/templates/:id/toggle
 * Toggle notification template active status
 */
router.put('/notifications/templates/:id/toggle', authenticate, isSuperAdmin, async (req, res, next) => {
  try {
    const { id } = req.params;
    
    const template = await prisma.notificationTemplate.findUnique({ where: { id } });
    if (!template) {
      return res.status(404).json({
        success: false,
        error: { message: 'Template not found' }
      });
    }
    
    const updated = await prisma.notificationTemplate.update({
      where: { id },
      data: { isActive: !template.isActive }
    });
    
    res.json({
      success: true,
      message: `Template ${updated.isActive ? 'activated' : 'deactivated'}`,
      data: updated
    });
  } catch (error) {
    next(error);
  }
});

// ===========================================
// Reports
// ===========================================

/**
 * DELETE /api/v1/admin/invoices/:id
 * Soft delete an invoice
 */
router.delete('/invoices/:id', authenticate, isSuperAdmin, async (req, res, next) => {
  try {
    const { id } = req.params;
    
    // Soft delete by updating status
    await prisma.invoice.update({
      where: { id },
      data: { status: 'REFUNDED' } // Using REFUNDED as soft delete
    });
    
    res.json({
      success: true,
      message: 'Invoice deleted'
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/admin/accounts/reset
 * Reset all accounts (usage, plan counters, messages count)
 */
router.post('/accounts/reset', authenticate, isSuperAdmin, async (req, res, next) => {
  try {
    // Reset all companies' usage counters
    await prisma.company.updateMany({
      data: {
        messagesUsed: 0
      }
    });
    
    // Log the action
    await prisma.activityLog.create({
      data: {
        userId: req.user.id,
        action: 'ADMIN_RESET_ALL_ACCOUNTS',
        entity: 'company',
        details: JSON.stringify({ resetAt: new Date() })
      }
    });
    
    res.json({
      success: true,
      message: 'All accounts reset successfully'
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/admin/reports/export
 * Export reports as PDF/Excel data
 */
router.get('/reports/export', authenticate, isSuperAdmin, async (req, res, next) => {
  try {
    const { format = 'json', days = 30 } = req.query;
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - parseInt(days));
    
    // Get comprehensive report data
    const [
      invoices,
      subscriptions,
      companies,
      totalRevenue,
      messageStats
    ] = await prisma.$transaction([
      prisma.invoice.findMany({
        where: { createdAt: { gte: startDate }, status: { not: 'REFUNDED' } },
        include: { company: { select: { name: true } } },
        orderBy: { createdAt: 'desc' }
      }),
      prisma.subscription.findMany({
        where: { createdAt: { gte: startDate } },
        include: { 
          company: { select: { name: true } },
          plan: { select: { name: true, price: true } }
        }
      }),
      prisma.company.findMany({
        select: {
          id: true,
          name: true,
          plan: true,
          messagesUsed: true,
          messageLimit: true,
          createdAt: true
        }
      }),
      prisma.invoice.aggregate({
        where: { status: 'PAID', createdAt: { gte: startDate } },
        _sum: { amount: true }
      }),
      prisma.message.groupBy({
        by: ['role'],
        where: { createdAt: { gte: startDate } },
        _count: { id: true }
      })
    ]);
    
    // Calculate costs - AI tokens
    const tokenCosts = await prisma.message.aggregate({
      where: { 
        role: 'ASSISTANT',
        createdAt: { gte: startDate },
        tokens: { gt: 0 }
      },
      _sum: { tokens: true }
    });
    
    // Get SMS costs
    const smsLogs = await prisma.smsLog.findMany({
      where: { 
        createdAt: { gte: startDate },
        status: { in: ['sent', 'delivered'] }
      }
    });
    const smsCost = smsLogs.length * 0.15; // Approx cost per SMS
    
    // Get WhatsApp session costs (estimate based on active sessions)
    const whatsappSessions = await prisma.channel.count({
      where: { 
        type: 'WHATSAPP',
        status: 'CONNECTED'
      }
    });
    const whatsappCost = whatsappSessions * 50; // Monthly cost per session
    
    const USD_TO_EGP = 49.45;
    const totalTokens = tokenCosts._sum.tokens || 0;
    const tokenCostUSD = (totalTokens / 1000000) * 0.15; // GPT-4o-mini pricing
    const tokenCostEGP = tokenCostUSD * USD_TO_EGP;
    
    // Total costs
    const totalCosts = tokenCostEGP + smsCost + whatsappCost;
    
    const totalRevenueEGP = Number(totalRevenue._sum.amount) || 0;
    const netProfit = totalRevenueEGP - totalCosts;
    
    const reportData = {
      period: {
        start: startDate,
        end: new Date(),
        days: parseInt(days)
      },
      revenue: {
        total: totalRevenueEGP,
        currency: 'EGP'
      },
      costs: {
        tokens: totalTokens,
        tokenCostUSD: tokenCostUSD.toFixed(4),
        tokenCostEGP: tokenCostEGP.toFixed(2),
        smsCost: smsCost.toFixed(2),
        whatsappCost: whatsappCost.toFixed(2),
        totalCosts: totalCosts.toFixed(2),
        exchangeRate: USD_TO_EGP
      },
      profit: {
        net: netProfit.toFixed(2),
        margin: totalRevenueEGP > 0 ? ((netProfit / totalRevenueEGP) * 100).toFixed(2) + '%' : '0%'
      },
      invoices: invoices.map(inv => ({
        id: inv.id,
        invoiceNumber: inv.invoiceNumber,
        company: inv.company?.name,
        amount: Number(inv.amount),
        status: inv.status,
        createdAt: inv.createdAt
      })),
      subscriptions: subscriptions.length,
      companies: companies.length,
      messages: {
        user: messageStats.find(m => m.role === 'USER')?._count?.id || 0,
        assistant: messageStats.find(m => m.role === 'ASSISTANT')?._count?.id || 0,
        sms: smsLogs.length
      },
      generatedAt: new Date()
    };
    
    res.json({
      success: true,
      data: reportData
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/admin/reports/profit
 * Get real profit calculation with all costs
 */
router.get('/reports/profit', authenticate, isSuperAdmin, async (req, res, next) => {
  try {
    const { days = 30 } = req.query;
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - parseInt(days));
    
    // Total paid invoices
    const totalRevenue = await prisma.invoice.aggregate({
      where: { 
        status: 'PAID', 
        createdAt: { gte: startDate } 
      },
      _sum: { amount: true }
    });
    
    // AI Token costs
    const tokenCosts = await prisma.message.aggregate({
      where: { 
        role: 'ASSISTANT',
        createdAt: { gte: startDate },
        tokens: { gt: 0 }
      },
      _sum: { tokens: true }
    });
    
    // SMS costs
    const smsCount = await prisma.smsLog.count({
      where: { 
        createdAt: { gte: startDate },
        status: { in: ['sent', 'delivered'] }
      }
    });
    
    // WhatsApp sessions
    const whatsappSessions = await prisma.channel.count({
      where: { type: 'WHATSAPP', status: 'CONNECTED' }
    });
    
    const USD_TO_EGP = 49.45;
    const totalTokens = tokenCosts._sum.tokens || 0;
    const aiCost = (totalTokens / 1000000) * 0.15 * USD_TO_EGP;
    const smsCost = smsCount * 0.15;
    const whatsappCost = whatsappSessions * 50;
    
    const totalCost = aiCost + smsCost + whatsappCost;
    const totalPaid = Number(totalRevenue._sum.amount) || 0;
    const profit = totalPaid - totalCost;
    
    res.json({
      success: true,
      data: {
        totalRevenue: totalPaid,
        costs: {
          ai: aiCost.toFixed(2),
          sms: smsCost.toFixed(2),
          whatsapp: whatsappCost.toFixed(2),
          total: totalCost.toFixed(2)
        },
        profit: profit.toFixed(2),
        profitMargin: totalPaid > 0 ? ((profit / totalPaid) * 100).toFixed(2) + '%' : '0%',
        currency: 'EGP',
        period: {
          days: parseInt(days),
          start: startDate,
          end: new Date()
        }
      }
    });
  } catch (error) {
    next(error);
  }
});

// ===========================================
// Server Status
// ===========================================

/**
 * GET /api/v1/admin/server-status
 * Get server status including WhatsApp sessions
 */
router.get('/server-status', authenticate, isSuperAdmin, async (req, res, next) => {
  try {
    // System metrics
    const cpuUsage = os.loadavg()[0];
    const totalMemory = os.totalmem();
    const freeMemory = os.freemem();
    const usedMemory = totalMemory - freeMemory;
    const memoryUsagePercent = ((usedMemory / totalMemory) * 100).toFixed(2);
    
    // Get WhatsApp sessions from database
    const whatsappSessions = await prisma.channel.findMany({
      where: { type: 'WHATSAPP' },
      select: {
        id: true,
        status: true,
        phoneNumber: true,
        lastActiveAt: true,
        company: { select: { id: true, name: true } }
      }
    });
    
    // Get recent errors from logs
    const recentErrors = await prisma.activityLog.findMany({
      where: {
        action: { contains: 'ERROR' }
      },
      orderBy: { createdAt: 'desc' },
      take: 20
    });
    
    // Count active vs inactive sessions
    const activeSessions = whatsappSessions.filter(s => s.status === 'CONNECTED').length;
    const totalSessions = whatsappSessions.length;
    
    res.json({
      success: true,
      data: {
        system: {
          cpu: {
            loadAverage: cpuUsage.toFixed(2),
            cores: os.cpus().length
          },
          memory: {
            total: Math.round(totalMemory / 1024 / 1024 / 1024) + ' GB',
            used: Math.round(usedMemory / 1024 / 1024 / 1024) + ' GB',
            free: Math.round(freeMemory / 1024 / 1024 / 1024) + ' GB',
            usagePercent: memoryUsagePercent + '%'
          },
          uptime: Math.round(os.uptime() / 3600) + ' hours',
          platform: os.platform(),
          nodeVersion: process.version
        },
        whatsapp: {
          totalSessions,
          activeSessions,
          inactiveSessions: totalSessions - activeSessions,
          sessions: whatsappSessions.map(s => ({
            id: s.id,
            companyId: s.company?.id,
            companyName: s.company?.name,
            phoneNumber: s.phoneNumber,
            status: s.status,
            lastActiveAt: s.lastActiveAt
          }))
        },
        recentErrors: recentErrors.slice(0, 10)
      }
    });
  } catch (error) {
    next(error);
  }
});

// ===========================================
// Bot Identity Settings
// ===========================================

/**
 * GET /api/v1/admin/bot-identity
 * Get bot identity settings
 */
router.get('/bot-identity', authenticate, async (req, res, next) => {
  try {
    const companyId = req.user.companyId;
    
    let identity = await prisma.botIdentity.findUnique({
      where: { companyId }
    });
    
    if (!identity) {
      identity = await prisma.botIdentity.create({
        data: { companyId }
      });
    }
    
    res.json({
      success: true,
      data: identity
    });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/v1/admin/bot-identity
 * Update bot identity settings
 */
router.put('/bot-identity', authenticate, async (req, res, next) => {
  try {
    const companyId = req.user.companyId;
    const { botName, botDescription, botGoal } = req.body;
    
    const identity = await prisma.botIdentity.upsert({
      where: { companyId },
      update: { botName, botDescription, botGoal },
      create: { companyId, botName, botDescription, botGoal }
    });
    
    res.json({
      success: true,
      message: 'Bot identity updated',
      data: identity
    });
  } catch (error) {
    next(error);
  }
});

// ===========================================
// Bot Languages Settings
// ===========================================

/**
 * GET /api/v1/admin/bot-languages
 * Get bot language settings
 */
router.get('/bot-languages', authenticate, async (req, res, next) => {
  try {
    const companyId = req.user.companyId;
    
    let languages = await prisma.botLanguages.findUnique({
      where: { companyId }
    });
    
    if (!languages) {
      languages = await prisma.botLanguages.create({
        data: { 
          companyId,
          supportedLanguages: JSON.stringify(['ar']),
          languageStyle: 'ammeya'
        }
      });
    }
    
    res.json({
      success: true,
      data: {
        ...languages,
        supportedLanguages: JSON.parse(languages.supportedLanguages || '["ar"]')
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/v1/admin/bot-languages
 * Update bot language settings
 */
router.put('/bot-languages', authenticate, async (req, res, next) => {
  try {
    const companyId = req.user.companyId;
    const { supportedLanguages, languageStyle } = req.body;
    
    const languages = await prisma.botLanguages.upsert({
      where: { companyId },
      update: { 
        supportedLanguages: JSON.stringify(supportedLanguages),
        languageStyle 
      },
      create: { 
        companyId,
        supportedLanguages: JSON.stringify(supportedLanguages),
        languageStyle 
      }
    });
    
    res.json({
      success: true,
      message: 'Bot languages updated',
      data: {
        ...languages,
        supportedLanguages: JSON.parse(languages.supportedLanguages || '["ar"]')
      }
    });
  } catch (error) {
    next(error);
  }
});

// ===========================================
// Bot Audio Settings
// ===========================================

/**
 * GET /api/v1/admin/bot-audio-settings
 * Get bot audio settings
 */
router.get('/bot-audio-settings', authenticate, async (req, res, next) => {
  try {
    const companyId = req.user.companyId;
    
    let audioSettings = await prisma.botAudioSettings.findUnique({
      where: { companyId }
    });
    
    if (!audioSettings) {
      audioSettings = await prisma.botAudioSettings.create({
        data: { companyId }
      });
    }
    
    res.json({
      success: true,
      data: audioSettings
    });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/v1/admin/bot-audio-settings
 * Update bot audio settings
 */
router.put('/bot-audio-settings', authenticate, async (req, res, next) => {
  try {
    const companyId = req.user.companyId;
    const { enableAudioReceive, enableSpeechToText, enableAudioResponses } = req.body;
    
    const audioSettings = await prisma.botAudioSettings.upsert({
      where: { companyId },
      update: { enableAudioReceive, enableSpeechToText, enableAudioResponses },
      create: { companyId, enableAudioReceive, enableSpeechToText, enableAudioResponses }
    });
    
    res.json({
      success: true,
      message: 'Bot audio settings updated',
      data: audioSettings
    });
  } catch (error) {
    next(error);
  }
});

// ===========================================
// Free Trial Settings
// ===========================================

/**
 * GET /api/v1/admin/free-trial-settings
 * Get free trial settings
 */
router.get('/free-trial-settings', authenticate, isSuperAdmin, async (req, res, next) => {
  try {
    let settings = await prisma.freeTrialSettings.findFirst();
    
    if (!settings) {
      settings = await prisma.freeTrialSettings.create({
        data: {}
      });
    }
    
    res.json({
      success: true,
      data: settings
    });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/v1/admin/free-trial-settings
 * Update free trial settings
 */
router.put('/free-trial-settings', authenticate, isSuperAdmin, async (req, res, next) => {
  try {
    const { trialDays, trialMessages, allowWhatsApp, allowFacebook, allowWebChat, allowVoice, isActive } = req.body;
    
    let settings = await prisma.freeTrialSettings.findFirst();
    
    if (settings) {
      settings = await prisma.freeTrialSettings.update({
        where: { id: settings.id },
        data: { trialDays, trialMessages, allowWhatsApp, allowFacebook, allowWebChat, allowVoice, isActive }
      });
    } else {
      settings = await prisma.freeTrialSettings.create({
        data: { trialDays, trialMessages, allowWhatsApp, allowFacebook, allowWebChat, allowVoice, isActive }
      });
    }
    
    res.json({
      success: true,
      message: 'Free trial settings updated',
      data: settings
    });
  } catch (error) {
    next(error);
  }
});

// ===========================================
// Client Settings
// ===========================================

/**
 * GET /api/v1/admin/client-settings
 * Get client settings for current company
 */
router.get('/client-settings', authenticate, async (req, res, next) => {
  try {
    const companyId = req.user.companyId;
    
    let settings = await prisma.clientSettings.findUnique({
      where: { companyId }
    });
    
    if (!settings) {
      settings = await prisma.clientSettings.create({
        data: { 
          companyId,
          allowGroupMessages: false
        }
      });
    }
    
    res.json({
      success: true,
      data: settings
    });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/v1/admin/client-settings
 * Update client settings
 */
router.put('/client-settings', authenticate, async (req, res, next) => {
  try {
    const companyId = req.user.companyId;
    const { allowGroupMessages, storeSlug } = req.body;
    
    const settings = await prisma.clientSettings.upsert({
      where: { companyId },
      update: { 
        allowGroupMessages: allowGroupMessages ?? false,
        storeSlug: storeSlug || null
      },
      create: { 
        companyId,
        allowGroupMessages: allowGroupMessages ?? false,
        storeSlug: storeSlug || null
      }
    });
    
    res.json({
      success: true,
      message: 'Settings updated',
      data: settings
    });
  } catch (error) {
    next(error);
  }
});

// ===========================================
// WhatsApp Session Management
// ===========================================

/**
 * GET /api/v1/admin/whatsapp-sessions
 * Get all WhatsApp sessions (for pooling management)
 */
router.get('/whatsapp-sessions', authenticate, isSuperAdmin, async (req, res, next) => {
  try {
    const sessions = await prisma.whatsAppSession.findMany({
      orderBy: { lastSeen: 'desc' }
    });
    
    res.json({
      success: true,
      data: sessions
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/admin/whatsapp-sessions/cleanup
 * Clean up frozen/inactive WhatsApp sessions
 */
router.post('/whatsapp-sessions/cleanup', authenticate, isSuperAdmin, async (req, res, next) => {
  try {
    const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000);
    
    // Mark frozen sessions
    const frozenSessions = await prisma.whatsAppSession.updateMany({
      where: {
        status: 'CONNECTED',
        lastSeen: { lt: tenMinutesAgo }
      },
      data: { status: 'FROZEN' }
    });
    
    // Delete old disconnected sessions
    const deletedSessions = await prisma.whatsAppSession.deleteMany({
      where: {
        status: { in: ['DISCONNECTED', 'ERROR'] },
        updatedAt: { lt: new Date(Date.now() - 24 * 60 * 60 * 1000) } // Older than 1 day
      }
    });
    
    res.json({
      success: true,
      message: 'Cleanup completed',
      data: {
        frozenCount: frozenSessions.count,
        deletedCount: deletedSessions.count
      }
    });
  } catch (error) {
    next(error);
  }
});


// ===========================================
// Admin Leads Management (Trial Users)
// ===========================================

/**
 * GET /api/v1/admin/leads
 * Get all trial user leads for admin
 */
router.get('/leads', authenticate, isSuperAdmin, async (req, res, next) => {
  try {
    const { page = 1, limit = 20, status, search, sortBy = 'createdAt', sortOrder = 'desc' } = req.query;
    
    const result = await leadsService.getLeads({ page, limit, status, search, sortBy, sortOrder });
    
    res.json({
      success: true,
      ...result
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/admin/leads/stats
 * Get lead statistics
 */
router.get('/leads/stats', authenticate, isSuperAdmin, async (req, res, next) => {
  try {
    const stats = await leadsService.getLeadStats();
    
    res.json({
      success: true,
      data: stats
    });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/v1/admin/leads/:id/status
 * Update lead status
 */
router.put('/leads/:id/status', authenticate, isSuperAdmin, async (req, res, next) => {
  try {
    const { status, notes } = req.body;
    
    if (!status) {
      return res.status(400).json({
        success: false,
        error: { message: 'Status is required' }
      });
    }
    
    const lead = await leadsService.updateLeadStatus(req.params.id, status, notes);
    
    res.json({
      success: true,
      message: 'Lead status updated',
      data: lead
    });
  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /api/v1/admin/leads/:id
 * Delete a lead
 */
router.delete('/leads/:id', authenticate, isSuperAdmin, async (req, res, next) => {
  try {
    await leadsService.deleteLead(req.params.id);
    
    res.json({
      success: true,
      message: 'Lead deleted'
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/admin/leads/sync
 * Sync existing trial users as leads
 */
router.post('/leads/sync', authenticate, isSuperAdmin, async (req, res, next) => {
  try {
    const result = await leadsService.syncExistingTrialUsers();
    
    res.json({
      success: true,
      message: `Synced ${result.synced} trial users as leads`,
      data: result
    });
  } catch (error) {
    next(error);
  }
});

// ===========================================
// Stores Management
// ===========================================

/**
 * GET /api/v1/admin/stores
 * Get all stores/websites
 */
router.get('/stores', authenticate, isSuperAdmin, async (req, res, next) => {
  try {
    const { search, status } = req.query;
    
    // Get all website settings with company and owner info
    const stores = await prisma.websiteSettings.findMany({
      where: {
        isEnabled: true,
        ...(status === 'published' ? { isPublished: true } : {}),
        ...(status === 'draft' ? { isPublished: false } : {}),
      },
      include: {
        company: {
          select: {
            id: true,
            name: true,
            logo: true,
            slug: true,
            users: {
              where: { role: 'ADMIN' },
              take: 1,
              select: { id: true, name: true, email: true }
            }
          }
        }
      },
      orderBy: { createdAt: 'desc' }
    });
    
    // Get stats for each store
    const storesWithStats = await Promise.all(stores.map(async (store) => {
      const [productCount, orderCount, orderStats] = await Promise.all([
        prisma.product.count({ where: { companyId: store.companyId, inStock: true } }),
        prisma.order.count({ where: { companyId: store.companyId } }),
        prisma.order.aggregate({
          where: { 
            companyId: store.companyId,
            status: { not: 'CANCELLED' }
          },
          _sum: { total: true }
        })
      ]);
      
      return {
        id: store.id,
        companyId: store.companyId,
        companyName: store.company?.name || 'Unknown',
        companyLogo: store.company?.logo,
        slug: store.company?.slug || '',
        isEnabled: store.isEnabled,
        isPublished: store.isPublished,
        primaryColor: store.primaryColor,
        secondaryColor: store.secondaryColor,
        template: store.template,
        createdAt: store.createdAt,
        updatedAt: store.updatedAt,
        owner: store.company?.users?.[0] || null,
        stats: {
          products: productCount,
          orders: orderCount,
          totalRevenue: Number(orderStats._sum.total) || 0,
          visitors: 0 // Placeholder for analytics
        }
      };
    }));
    
    // Apply search filter
    let filteredStores = storesWithStats;
    if (search) {
      const searchLower = search.toLowerCase();
      filteredStores = storesWithStats.filter(store => 
        store.companyName?.toLowerCase().includes(searchLower) ||
        store.slug?.toLowerCase().includes(searchLower) ||
        store.owner?.name?.toLowerCase().includes(searchLower) ||
        store.owner?.email?.toLowerCase().includes(searchLower)
      );
    }
    
    res.json({
      success: true,
      data: filteredStores
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/admin/stores/stats
 * Get overall store statistics
 */
router.get('/stores/stats', authenticate, isSuperAdmin, async (req, res, next) => {
  try {
    const [totalStores, publishedStores, allOrders, totalRevenue] = await Promise.all([
      prisma.websiteSettings.count({ where: { isEnabled: true } }),
      prisma.websiteSettings.count({ where: { isEnabled: true, isPublished: true } }),
      prisma.order.count({ where: { channelType: 'WEB' } }),
      prisma.order.aggregate({
        where: { 
          channelType: 'WEB',
          status: { not: 'CANCELLED' }
        },
        _sum: { total: true }
      })
    ]);
    
    res.json({
      success: true,
      data: {
        totalStores,
        publishedStores,
        draftStores: totalStores - publishedStores,
        totalOrders: allOrders,
        totalRevenue: Number(totalRevenue._sum.total) || 0
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Helper function to convert BigInt to Number safely
 */
function toNumber(value) {
  if (typeof value === 'bigint') {
    return Number(value);
  }
  if (value === null || value === undefined) {
    return 0;
  }
  return Number(value);
}

/**
 * GET /api/v1/admin/accounting/data
 * Get comprehensive accounting data for integration with company accounting system
 * Includes: Leads, Admin Reports, Client Accounts, Sales, Subscriptions, Profits
 */
router.get('/accounting/data', authenticate, isSuperAdmin, async (req, res, next) => {
  try {
    const days = parseInt(req.query.days) || 30;
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);
    startDate.setHours(0, 0, 0, 0);

    // USD to EGP exchange rate
    const USD_TO_EGP = 49.45;

    // Exclude companies using their own OpenAI API, inactive companies, and hidden subscriptions
    const excludeOwnApiCompanies = {
      OR: [
        { openaiApiKey: null },
        { openaiApiKey: '' },
      ],
      hideSubscriptions: { not: true },
      isActive: true,
    };

    // ===========================================
    // 1. LEADS (Clients without active subscriptions)
    // ===========================================
    const leadsData = await leadsService.getLeads({ page: 1, limit: 10000 });
    const leads = leadsData.data.map(lead => ({
      id: lead.id,
      userId: lead.userId,
      companyId: lead.companyId,
      name: lead.name,
      email: lead.email,
      phone: lead.phone,
      companyName: lead.companyName,
      status: lead.status,
      notes: lead.notes,
      source: lead.source,
      convertedAt: lead.convertedAt,
      subscriptionId: lead.subscriptionId,
      createdAt: lead.createdAt,
      updatedAt: lead.updatedAt,
      companyPlan: lead.company?.plan,
      trialEndDate: lead.company?.trialEndDate,
      subscriptionEndDate: lead.company?.subscriptionEndDate,
    }));

    // ===========================================
    // 2. ADMIN REPORTS (Sales & Subscriptions)
    // ===========================================
    
    // Total revenue from subscriptions
    const subscriptionsRevenueResult = await prisma.subscription.aggregate({
      where: {
        createdAt: { gte: startDate },
        company: excludeOwnApiCompanies,
      },
      _sum: { amount: true }
    });
    const totalRevenue = subscriptionsRevenueResult._sum.amount || 0;

    // Subscription counts
    const [totalSubscriptions, activeSubscriptions, expiredSubscriptions] = await Promise.all([
      prisma.subscription.count({
        where: {
          createdAt: { gte: startDate },
          company: excludeOwnApiCompanies,
        },
      }),
      prisma.subscription.count({
        where: {
          status: 'ACTIVE',
          company: excludeOwnApiCompanies,
        },
      }),
      prisma.subscription.count({
        where: {
          status: { in: ['EXPIRED', 'CANCELLED'] },
          company: excludeOwnApiCompanies,
        },
      }),
    ]);

    // Revenue by plan
    const subscriptionsWithPlans = await prisma.subscription.findMany({
      where: {
        createdAt: { gte: startDate },
        company: excludeOwnApiCompanies,
      },
      include: {
        plan: { select: { name: true } },
        company: { select: { name: true } }
      }
    });

    const planRevenue = {};
    subscriptionsWithPlans.forEach(sub => {
      const planName = sub.plan?.name?.toUpperCase() || 'OTHER';
      const amount = Number(sub.amount) || 0;
      if (!planRevenue[planName]) {
        planRevenue[planName] = { revenue: 0, count: 0 };
      }
      planRevenue[planName].revenue += amount;
      planRevenue[planName].count += 1;
    });

    // Monthly revenue (last 6 months)
    const monthlyRevenue = [];
    for (let i = 5; i >= 0; i--) {
      const monthStart = new Date();
      monthStart.setMonth(monthStart.getMonth() - i);
      monthStart.setDate(1);
      monthStart.setHours(0, 0, 0, 0);

      const monthEnd = new Date(monthStart);
      monthEnd.setMonth(monthEnd.getMonth() + 1);
      monthEnd.setDate(0);
      monthEnd.setHours(23, 59, 59, 999);

      const monthResult = await prisma.subscription.aggregate({
        where: {
          createdAt: { gte: monthStart, lte: monthEnd },
          company: excludeOwnApiCompanies,
        },
        _sum: { amount: true }
      });

      const monthName = monthStart.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
      monthlyRevenue.push({
        month: monthName,
        revenue: Number(monthResult._sum.amount) || 0
      });
    }

    // Recent invoices
    const recentInvoices = await prisma.invoice.findMany({
      where: {
        createdAt: { gte: startDate },
        company: excludeOwnApiCompanies,
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        company: { select: { name: true, id: true } }
      }
    });

    // Token costs calculation
    const messages = await prisma.message.findMany({
      where: {
        role: 'ASSISTANT',
        tokens: { gt: 0 },
        createdAt: { gte: startDate },
        conversation: {
          company: excludeOwnApiCompanies,
        },
      },
      select: {
        tokens: true,
        metadata: true,
        conversation: {
          select: {
            company: { select: { aiModel: true } }
          }
        }
      }
    });

    const MODEL_PRICING = {
      'gpt-4o-mini': { input: 0.150, output: 0.600 },
      'gpt-4o': { input: 2.50, output: 10.00 },
      'gpt-4-turbo': { input: 10.00, output: 30.00 },
      'gpt-4-turbo-preview': { input: 10.00, output: 30.00 },
      'gpt-4': { input: 30.00, output: 60.00 },
      'gpt-3.5-turbo': { input: 0.50, output: 1.50 },
      'default': { input: 0.150, output: 0.600 }
    };

    let totalTokens = 0;
    let totalPromptTokens = 0;
    let totalCompletionTokens = 0;
    let tokenCostUSD = 0;

    for (const msg of messages) {
      const totalMsgTokens = msg.tokens || 0;
      totalTokens += totalMsgTokens;

      let promptTokens = 0;
      let completionTokens = 0;
      let model = 'gpt-4o-mini';

      try {
        if (msg.metadata) {
          const meta = JSON.parse(msg.metadata);
          model = meta.model || msg.conversation?.company?.aiModel || 'gpt-4o-mini';
          promptTokens = meta.promptTokens || Math.floor(totalMsgTokens * 0.7);
          completionTokens = meta.completionTokens || (totalMsgTokens - promptTokens);
        } else {
          promptTokens = Math.floor(totalMsgTokens * 0.7);
          completionTokens = totalMsgTokens - promptTokens;
          model = msg.conversation?.company?.aiModel || 'gpt-4o-mini';
        }
      } catch (e) {
        promptTokens = Math.floor(totalMsgTokens * 0.7);
        completionTokens = totalMsgTokens - promptTokens;
        model = msg.conversation?.company?.aiModel || 'gpt-4o-mini';
      }

      totalPromptTokens += promptTokens;
      totalCompletionTokens += completionTokens;

      const pricing = MODEL_PRICING[model] || MODEL_PRICING['default'];
      const inputCost = (promptTokens / 1000000) * pricing.input;
      const outputCost = (completionTokens / 1000000) * pricing.output;
      tokenCostUSD += inputCost + outputCost;
    }

    const tokenCostEGP = tokenCostUSD * USD_TO_EGP;
    const netProfitEGP = Number(totalRevenue) - tokenCostEGP;

    // ===========================================
    // 3. CLIENT ACCOUNTS (Complete client data)
    // ===========================================
    const allCompanies = await prisma.company.findMany({
      where: { isActive: true },
      include: {
        users: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            role: true,
            createdAt: true,
            isActive: true,
          }
        },
        subscriptions: {
          orderBy: { createdAt: 'desc' },
          include: {
            plan: { select: { name: true, price: true } }
          }
        },
        websiteSettings: {
          select: {
            id: true,
            isEnabled: true,
            isPublished: true,
            createdAt: true,
          }
        }
      }
    });

    const clientAccounts = await Promise.all(allCompanies.map(async (company) => {
      // Check if company has active subscription
      const now = new Date();
      const activeSubscription = company.subscriptions.find(
        sub => sub.status === 'ACTIVE' && new Date(sub.endDate) > now
      );

      const subscriptionStatus = activeSubscription ? 'active' : 
                                 (company.plan === 'TRIAL' && company.trialEndDate && new Date(company.trialEndDate) > now) ? 'trial' : 
                                 'expired';

      // Get total sales for this company (if ecommerce)
      let companySales = null;
      let companyProfit = null;
      if (company.businessType === 'ecommerce') {
        const salesResult = await prisma.order.aggregate({
          where: {
            companyId: company.id,
            status: { not: 'CANCELLED' },
          },
          _sum: { total: true },
          _count: { id: true }
        });

        companySales = {
          totalSales: toNumber(salesResult._sum.total),
          totalOrders: toNumber(salesResult._count.id),
        };

        // Calculate profit (sales - subscription costs for this company)
        const companySubscriptionRevenue = company.subscriptions
          .filter(sub => sub.createdAt >= startDate)
          .reduce((sum, sub) => sum + Number(sub.amount || 0), 0);
        
        companyProfit = {
          totalSales: companySales.totalSales,
          subscriptionRevenue: companySubscriptionRevenue,
          netProfit: companySales.totalSales - companySubscriptionRevenue,
        };
      }

      // Get website status
      const hasWebsite = company.websiteSettings && company.websiteSettings.length > 0;
      const websiteStatus = hasWebsite ? {
        hasWebsite: true,
        isPublished: company.websiteSettings[0].isPublished,
        isEnabled: company.websiteSettings[0].isEnabled,
        createdAt: company.websiteSettings[0].createdAt,
      } : { hasWebsite: false };

      return {
        companyId: company.id,
        companyName: company.name,
        slug: company.slug,
        businessType: company.businessType,
        businessCategory: company.businessCategory,
        plan: company.plan,
        subscriptionStatus,
        trialEndDate: company.trialEndDate,
        subscriptionEndDate: company.subscriptionEndDate,
        createdAt: company.createdAt,
        isActive: company.isActive,
        users: company.users,
        subscriptions: company.subscriptions.map(sub => ({
          id: sub.id,
          planName: sub.plan?.name,
          planPrice: sub.plan?.price ? Number(sub.plan.price) : null,
          amount: Number(sub.amount),
          status: sub.status,
          startDate: sub.startDate,
          endDate: sub.endDate,
          createdAt: sub.createdAt,
        })),
        website: websiteStatus,
        sales: companySales,
        profit: companyProfit,
      };
    }));

    // ===========================================
    // 4. STORE/WEBSITE SALES REPORTS
    // ===========================================
    const ecommerceCompanies = await prisma.company.findMany({
      where: {
        businessType: 'ecommerce',
        isActive: true,
      },
      select: { id: true }
    });

    const storeSalesResult = await prisma.order.aggregate({
      where: {
        company: {
          businessType: 'ecommerce',
          isActive: true,
        },
        status: { not: 'CANCELLED' },
        createdAt: { gte: startDate },
      },
      _sum: { total: true },
      _count: { id: true }
    });

    const storeSubscriptionsRevenueResult = await prisma.subscription.aggregate({
      where: {
        createdAt: { gte: startDate },
        company: {
          businessType: 'ecommerce',
          isActive: true,
          ...excludeOwnApiCompanies,
        },
      },
      _sum: { amount: true }
    });

    // ===========================================
    // RESPONSE
    // ===========================================
    res.json({
      success: true,
      data: {
        // Leads data
        leads: {
          total: leads.length,
          data: leads,
        },
        
        // Admin reports
        reports: {
          totalRevenue: toNumber(totalRevenue),
          totalRevenueEGP: toNumber(totalRevenue),
          totalSubscriptions: toNumber(totalSubscriptions),
          activeSubscriptions: toNumber(activeSubscriptions),
          expiredSubscriptions: toNumber(expiredSubscriptions),
          revenueByPlan: Object.entries(planRevenue).map(([plan, data]) => ({
            plan,
            revenue: data.revenue,
            count: data.count,
          })),
          monthlyRevenue,
          recentInvoices: recentInvoices.map(inv => ({
            id: inv.id,
            companyId: inv.companyId,
            companyName: inv.company?.name || 'Unknown',
            amount: toNumber(inv.amount),
            status: inv.status,
            createdAt: inv.createdAt,
          })),
          tokenStats: {
            totalTokens: toNumber(totalTokens),
            totalPromptTokens: toNumber(totalPromptTokens),
            totalCompletionTokens: toNumber(totalCompletionTokens),
            totalMessages: messages.length,
            tokenCostUSD: tokenCostUSD.toFixed(4),
            tokenCostEGP: tokenCostEGP.toFixed(2),
            netProfitEGP: netProfitEGP.toFixed(2),
            exchangeRate: USD_TO_EGP,
          },
          storeStats: {
            totalStores: ecommerceCompanies.length,
            totalStoreSales: toNumber(storeSalesResult._sum.total),
            totalStoreOrders: toNumber(storeSalesResult._count.id),
            storeSubscriptionsRevenue: toNumber(storeSubscriptionsRevenueResult._sum.amount),
          },
        },

        // Client accounts (complete data)
        clients: {
          total: clientAccounts.length,
          data: clientAccounts,
        },

        // Metadata
        metadata: {
          generatedAt: new Date().toISOString(),
          dateRange: {
            startDate: startDate.toISOString(),
            endDate: new Date().toISOString(),
            days,
          },
          exchangeRate: USD_TO_EGP,
        },
      }
    });
  } catch (error) {
    logger.error('Error fetching accounting data:', error);
    next(error);
  }
});

export default router;

