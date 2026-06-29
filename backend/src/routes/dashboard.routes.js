/**
 * ===========================================
 * Dashboard Routes
 * ===========================================
 */

import { Router } from 'express';
import { prisma } from '../config/database.js';
import { authenticate, isSuperAdmin } from '../middleware/auth.js';
import { visitorService } from '../services/visitor.service.js';
import { companyService } from '../services/company.service.js';
import { conversationService } from '../services/conversation.service.js';

const router = Router();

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
 * GET /api/v1/dashboard/overview
 * Get dashboard overview stats
 */
router.get('/overview', authenticate, async (req, res, next) => {
  try {
    const companyId = req.user.companyId;

    // If user is SUPER_ADMIN without a company, return global stats
    if (!companyId && req.user.role === 'SUPER_ADMIN') {
      // Exclude companies using their own OpenAI API
      const excludeOwnApiCompanies = {
        OR: [
          { openaiApiKey: null },
          { openaiApiKey: '' },
        ],
        hideSubscriptions: { not: true },
      };

      const [
        totalCompanies,
        totalUsers,
        totalConversations,
        totalMessages,
      ] = await prisma.$transaction([
        prisma.company.count({ where: excludeOwnApiCompanies }),
        prisma.user.count({
          where: {
            company: excludeOwnApiCompanies,
          },
        }),
        prisma.conversation.count({
          where: {
            company: excludeOwnApiCompanies,
          },
        }),
        prisma.message.count({
          where: {
            conversation: {
              company: excludeOwnApiCompanies,
            },
          },
        }),
      ]);

      return res.json({
        success: true,
        data: {
          conversations: {
            total: totalConversations,
            today: 0,
            active: 0,
          },
          messages: {
            total: totalMessages,
            today: 0,
          },
          knowledgeBase: 0,
          products: 0,
          channels: [],
          isAdmin: true,
          adminStats: {
            companies: totalCompanies,
            users: totalUsers,
          },
        },
      });
    }

    // Regular user with company
    if (!companyId) {
      return res.json({
        success: true,
        data: {
          conversations: { total: 0, today: 0, active: 0 },
          messages: { total: 0, today: 0 },
          knowledgeBase: 0,
          products: 0,
          channels: [],
        },
      });
    }

    // Get date ranges
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    
    const weekAgo = new Date(today);
    weekAgo.setDate(weekAgo.getDate() - 7);

    const [
      totalConversations,
      todayConversations,
      totalMessages,
      todayMessages,
      activeConversations,
      knowledgeBaseCount,
      productCount,
      channelStats,
    ] = await prisma.$transaction([
      prisma.conversation.count({ where: { companyId } }),
      prisma.conversation.count({
        where: { companyId, createdAt: { gte: today } },
      }),
      prisma.message.count({
        where: { conversation: { companyId } },
      }),
      prisma.message.count({
        where: {
          conversation: { companyId },
          createdAt: { gte: today },
        },
      }),
      prisma.conversation.count({
        where: { companyId, status: 'ACTIVE' },
      }),
      prisma.knowledgeBase.count({ where: { companyId } }),
      prisma.product.count({ where: { companyId } }),
      prisma.channel.findMany({
        where: { companyId },
        select: { type: true, status: true },
      }),
    ]);

    res.json({
      success: true,
      data: {
        conversations: {
          total: totalConversations,
          today: todayConversations,
          active: activeConversations,
        },
        messages: {
          total: totalMessages,
          today: todayMessages,
        },
        knowledgeBase: knowledgeBaseCount,
        products: productCount,
        channels: channelStats,
      },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/dashboard/store-stats
 * Get store statistics for e-commerce stores
 */
router.get('/store-stats', authenticate, async (req, res, next) => {
  try {
    const companyId = req.user.companyId;

    if (!companyId) {
      return res.json({
        success: true,
        data: {
          totalProducts: 0,
          totalSales: 0,
          todaySales: 0,
          totalOrders: 0,
          pendingOrders: 0,
          completedOrders: 0,
          bestSellingProducts: [],
        },
      });
    }

    // Get date ranges
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    // Get product count
    const totalProducts = await prisma.product.count({
      where: { companyId },
    });

    // Get order statistics
    const [
      totalOrders,
      pendingOrders,
      completedOrders,
      totalRevenue,
      todayRevenue,
      allOrders,
    ] = await Promise.all([
      prisma.order.count({ where: { companyId } }),
      prisma.order.count({
        where: { companyId, status: 'PENDING' },
      }),
      prisma.order.count({
        where: { companyId, status: 'DELIVERED' },
      }),
      prisma.order.aggregate({
        where: {
          companyId,
          status: { not: 'CANCELLED' },
        },
        _sum: { total: true },
      }),
      prisma.order.aggregate({
        where: {
          companyId,
          status: { not: 'CANCELLED' },
          createdAt: { gte: today, lt: tomorrow },
        },
        _sum: { total: true },
      }),
      prisma.order.findMany({
        where: {
          companyId,
          status: { not: 'CANCELLED' },
        },
        select: {
          items: true,
        },
      }),
    ]);

    // Calculate best-selling products from order items
    const productSales = new Map();

    allOrders.forEach((order) => {
      try {
        let items = [];
        if (order.items) {
          items =
            typeof order.items === 'string'
              ? JSON.parse(order.items)
              : order.items;
        }

        if (Array.isArray(items)) {
          items.forEach((item) => {
            const productId = item.productId || item.id;
            const productTitle = item.title || item.name || 'منتج غير معروف';
            const quantity = item.quantity || 1;
            const price = item.price || 0;

            if (productId) {
              const current = productSales.get(productId) || {
                id: productId,
                title: productTitle,
                totalQuantity: 0,
                totalRevenue: 0,
              };
              current.totalQuantity += quantity;
              current.totalRevenue += price * quantity;
              productSales.set(productId, current);
            }
          });
        }
      } catch (e) {
        // Skip invalid order items
      }
    });

    // Get product details for best-selling products
    const bestSellingProductsArray = Array.from(productSales.values())
      .sort((a, b) => b.totalQuantity - a.totalQuantity)
      .slice(0, 10);

    // Fetch product details from database
    const productIds = bestSellingProductsArray.map((p) => p.id);
    const products = await prisma.product.findMany({
      where: {
        companyId,
        id: { in: productIds },
      },
      select: {
        id: true,
        title: true,
        image: true,
        price: true,
        currency: true,
      },
    });

    const productsMap = new Map(products.map((p) => [p.id, p]));

    const bestSellingProducts = bestSellingProductsArray.map((sale) => {
      const product = productsMap.get(sale.id);
      return {
        id: sale.id,
        title: product?.title || sale.title,
        image: product?.image || null,
        price: product?.price || 0,
        currency: product?.currency || 'EGP',
        totalQuantity: sale.totalQuantity,
        totalRevenue: sale.totalRevenue,
      };
    });

    res.json({
      success: true,
      data: {
        totalProducts,
        totalSales: Number(totalRevenue._sum.total) || 0,
        todaySales: Number(todayRevenue._sum.total) || 0,
        totalOrders,
        pendingOrders,
        completedOrders,
        bestSellingProducts,
      },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/dashboard/analytics
 * Get analytics data
 */
router.get('/analytics', authenticate, async (req, res, next) => {
  try {
    const companyId = req.user.companyId;
    const days = parseInt(req.query.days) || 7;

    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);
    startDate.setHours(0, 0, 0, 0);

    // Messages per day
    const messagesPerDay = await prisma.$queryRaw`
      SELECT 
        DATE(m.createdAt) as date,
        COUNT(*) as total,
        SUM(CASE WHEN m.role = 'USER' THEN 1 ELSE 0 END) as user_messages,
        SUM(CASE WHEN m.role = 'ASSISTANT' THEN 1 ELSE 0 END) as bot_messages
      FROM messages m
      JOIN conversations c ON m.conversationId = c.id
      WHERE c.companyId = ${companyId}
        AND m.createdAt >= ${startDate}
      GROUP BY DATE(m.createdAt)
      ORDER BY date ASC
    `;

    // Conversations per day
    const conversationsPerDay = await prisma.$queryRaw`
      SELECT 
        DATE(createdAt) as date,
        COUNT(*) as count
      FROM conversations
      WHERE companyId = ${companyId}
        AND createdAt >= ${startDate}
      GROUP BY DATE(createdAt)
      ORDER BY date ASC
    `;

    // Channel distribution
    const channelDistribution = await prisma.conversation.groupBy({
      by: ['channelType'],
      where: {
        companyId,
        createdAt: { gte: startDate },
      },
      _count: { id: true },
    });

    // Response time (approximation)
    const avgResponseTime = await prisma.$queryRaw`
      SELECT AVG(response_time) as avg_time
      FROM (
        SELECT 
          TIMESTAMPDIFF(SECOND, 
            (SELECT MAX(createdAt) FROM messages WHERE conversationId = m.conversationId AND role = 'USER' AND createdAt < m.createdAt),
            m.createdAt
          ) as response_time
        FROM messages m
        JOIN conversations c ON m.conversationId = c.id
        WHERE c.companyId = ${companyId}
          AND m.role = 'ASSISTANT'
          AND m.createdAt >= ${startDate}
      ) as response_times
      WHERE response_time IS NOT NULL AND response_time < 300
    `;

    // Convert BigInt values to numbers for JSON serialization
    const messagesPerDayConverted = messagesPerDay.map(row => ({
      date: row.date,
      total: Number(row.total),
      user_messages: Number(row.user_messages),
      bot_messages: Number(row.bot_messages),
    }));

    const conversationsPerDayConverted = conversationsPerDay.map(row => ({
      date: row.date,
      count: Number(row.count),
    }));

    res.json({
      success: true,
      data: {
        messagesPerDay: messagesPerDayConverted,
        conversationsPerDay: conversationsPerDayConverted,
        channelDistribution: channelDistribution.map((c) => ({
          channel: c.channelType,
          count: c._count.id,
        })),
        avgResponseTime: avgResponseTime[0]?.avg_time ? Number(avgResponseTime[0].avg_time) : 0,
      },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/dashboard/recent-conversations
 * Get recent conversations
 */
router.get('/recent-conversations', authenticate, async (req, res, next) => {
  try {
    const limit = parseInt(req.query.limit) || 10;
    const companyId = req.user.companyId;

    // If no company, return empty array
    if (!companyId) {
      return res.json({
        success: true,
        data: [],
      });
    }

    const conversations = await prisma.conversation.findMany({
      where: { companyId },
      orderBy: { lastMessageAt: 'desc' },
      take: limit,
      include: {
        messages: {
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
        _count: {
          select: { messages: true },
        },
      },
    });

    res.json({
      success: true,
      data: conversations,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/dashboard/activity-log
 * Get activity log
 */
router.get('/activity-log', authenticate, async (req, res, next) => {
  try {
    const limit = parseInt(req.query.limit) || 20;

    const logs = await prisma.activityLog.findMany({
      where: { companyId: req.user.companyId },
      orderBy: { createdAt: 'desc' },
      take: limit,
      include: {
        user: {
          select: { id: true, name: true, email: true },
        },
      },
    });

    res.json({
      success: true,
      data: logs,
    });
  } catch (error) {
    next(error);
  }
});

// ===========================================
// Super Admin Dashboard
// ===========================================

/**
 * GET /api/v1/dashboard/admin/overview
 * Super admin overview
 */
router.get('/admin/overview', authenticate, isSuperAdmin, async (req, res, next) => {
  try {
    // Exclude companies using their own OpenAI API
    const excludeOwnApiCompanies = {
      OR: [
        { openaiApiKey: null },
        { openaiApiKey: '' },
      ],
      hideSubscriptions: { not: true },
    };

    const [
      totalCompanies,
      activeCompanies,
      totalUsers,
      totalConversations,
      totalMessages,
      recentCompanies,
    ] = await prisma.$transaction([
      prisma.company.count({ where: excludeOwnApiCompanies }),
      prisma.company.count({ where: { isActive: true, ...excludeOwnApiCompanies } }),
      prisma.user.count({
        where: {
          company: excludeOwnApiCompanies,
        },
      }),
      prisma.conversation.count({
        where: {
          company: excludeOwnApiCompanies,
        },
      }),
      prisma.message.count({
        where: {
          conversation: {
            company: excludeOwnApiCompanies,
          },
        },
      }),
      prisma.company.findMany({
        where: excludeOwnApiCompanies,
        orderBy: { createdAt: 'desc' },
        take: 5,
        include: {
          _count: {
            select: { users: true, conversations: true },
          },
        },
      }),
    ]);

    res.json({
      success: true,
      data: {
        companies: {
          total: totalCompanies,
          active: activeCompanies,
        },
        users: totalUsers,
        conversations: totalConversations,
        messages: totalMessages,
        recentCompanies,
      },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/dashboard/admin/companies
 * List all companies with stats
 */
router.get('/admin/companies', authenticate, isSuperAdmin, async (req, res, next) => {
  try {
    const result = await companyService.list(req.query);

    res.json({
      success: true,
      ...result,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/dashboard/admin/stats
 * Get global admin statistics
 */
router.get('/admin/stats', authenticate, isSuperAdmin, async (req, res, next) => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    const weekAgo = new Date(today);
    weekAgo.setDate(weekAgo.getDate() - 7);
    
    const monthAgo = new Date(today);
    monthAgo.setMonth(monthAgo.getMonth() - 1);

    // Exclude companies using their own OpenAI API
    const excludeOwnApiCompanies = {
      OR: [
        { openaiApiKey: null },
        { openaiApiKey: '' },
      ],
      hideSubscriptions: { not: true },
    };

    const [
      totalCompanies,
      totalUsers,
      totalConversations,
      totalMessages,
      totalChannels,
      newCompaniesThisWeek,
      newUsersThisWeek,
      activeChannels,
      planDistribution,
      channelDistribution,
    ] = await prisma.$transaction([
      prisma.company.count({ where: excludeOwnApiCompanies }),
      prisma.user.count({
        where: {
          company: excludeOwnApiCompanies,
        },
      }),
      prisma.conversation.count({
        where: {
          company: excludeOwnApiCompanies,
        },
      }),
      prisma.message.count({
        where: {
          conversation: {
            company: excludeOwnApiCompanies,
          },
        },
      }),
      prisma.channel.count({
        where: {
          company: excludeOwnApiCompanies,
        },
      }),
      prisma.company.count({ where: { createdAt: { gte: weekAgo }, ...excludeOwnApiCompanies } }),
      prisma.user.count({
        where: {
          createdAt: { gte: weekAgo },
          company: excludeOwnApiCompanies,
        },
      }),
      prisma.channel.count({
        where: {
          status: 'CONNECTED',
          company: excludeOwnApiCompanies,
        },
      }),
      prisma.company.groupBy({
        by: ['plan'],
        where: excludeOwnApiCompanies,
        _count: { id: true },
      }),
      prisma.channel.groupBy({
        by: ['type'],
        where: {
          company: excludeOwnApiCompanies,
        },
        _count: { id: true },
      }),
    ]);

    res.json({
      success: true,
      data: {
        totals: {
          companies: totalCompanies,
          users: totalUsers,
          conversations: totalConversations,
          messages: totalMessages,
          channels: totalChannels,
        },
        thisWeek: {
          newCompanies: newCompaniesThisWeek,
          newUsers: newUsersThisWeek,
        },
        activeChannels,
        planDistribution: planDistribution.map((p) => ({
          plan: p.plan,
          count: p._count.id,
        })),
        channelDistribution: channelDistribution.map((c) => ({
          type: c.type,
          count: c._count.id,
        })),
      },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/dashboard/admin/reports
 * Get sales reports for admin with REAL data
 */
router.get('/admin/reports', authenticate, isSuperAdmin, async (req, res, next) => {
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
      isActive: true, // Only include active companies (exclude deleted companies)
    };

    // Total revenue calculation:
    // We use subscriptions as the source of truth since they're created for both:
    // 1. Online payments (via invoices) - subscription created when invoice is paid
    // 2. Manual/offline payments (activated by admin) - subscription created directly
    // This ensures all subscriptions are counted, including manually activated ones
    
    // Revenue from all subscriptions created in the date range
    // This includes both online and manually activated subscriptions
    const subscriptionsRevenueResult = await prisma.subscription.aggregate({
      where: {
        createdAt: { gte: startDate },
        company: excludeOwnApiCompanies,
      },
      _sum: { amount: true }
    });

    const totalRevenue = subscriptionsRevenueResult._sum.amount || 0;

    // Subscription counts (exclude companies with own API)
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

    // OpenAI pricing per 1M tokens (input/output separate)
    const MODEL_PRICING = {
      'gpt-4o-mini': { input: 0.150, output: 0.600 }, // $0.15/$0.60 per 1M tokens
      'gpt-4o': { input: 2.50, output: 10.00 }, // $2.50/$10.00 per 1M tokens
      'gpt-4-turbo': { input: 10.00, output: 30.00 }, // $10.00/$30.00 per 1M tokens
      'gpt-4-turbo-preview': { input: 10.00, output: 30.00 },
      'gpt-4': { input: 30.00, output: 60.00 }, // $30.00/$60.00 per 1M tokens
      'gpt-3.5-turbo': { input: 0.50, output: 1.50 }, // $0.50/$1.50 per 1M tokens
      'default': { input: 0.150, output: 0.600 }
    };

    // Calculate REAL token usage from messages table using actual OpenAI API data (exclude companies with own API)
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
            company: {
              select: { aiModel: true }
            }
          }
        }
      }
    });

    let totalTokens = 0;
    let totalPromptTokens = 0;
    let totalCompletionTokens = 0;
    let tokenCostUSD = 0;
    
    for (const msg of messages) {
      // Use tokens from database (which came from OpenAI API usage.total_tokens)
      const totalMsgTokens = msg.tokens || 0;
      totalTokens += totalMsgTokens;
      
      // Parse metadata to get actual prompt_tokens and completion_tokens from OpenAI API
      let promptTokens = 0;
      let completionTokens = 0;
      let model = 'gpt-4o-mini';
      
      try {
        if (msg.metadata) {
          const meta = JSON.parse(msg.metadata);
          model = meta.model || msg.conversation?.company?.aiModel || 'gpt-4o-mini';
          
          // Use actual tokens from OpenAI API response (stored in metadata)
          promptTokens = meta.promptTokens || 0;
          completionTokens = meta.completionTokens || 0;
          
          // If metadata doesn't have separate tokens, estimate from total
          if (!promptTokens && !completionTokens && totalMsgTokens > 0) {
            // Rough estimate: 70% prompt, 30% completion (can be adjusted)
            promptTokens = Math.floor(totalMsgTokens * 0.7);
            completionTokens = totalMsgTokens - promptTokens;
          }
        } else {
          // Fallback estimation if no metadata
          promptTokens = Math.floor(totalMsgTokens * 0.7);
          completionTokens = totalMsgTokens - promptTokens;
        }
      } catch (e) {
        // Fallback estimation on error
        promptTokens = Math.floor(totalMsgTokens * 0.7);
        completionTokens = totalMsgTokens - promptTokens;
        model = msg.conversation?.company?.aiModel || 'gpt-4o-mini';
      }
      
      totalPromptTokens += promptTokens;
      totalCompletionTokens += completionTokens;

      // Calculate cost using actual OpenAI pricing (separate input/output)
      const pricing = MODEL_PRICING[model] || MODEL_PRICING['default'];
      const inputCost = (promptTokens / 1000000) * pricing.input;
      const outputCost = (completionTokens / 1000000) * pricing.output;
      tokenCostUSD += inputCost + outputCost;
    }

    const totalMessages = messages.length;
    const tokenCostEGP = tokenCostUSD * USD_TO_EGP;

    // Calculate net profit
    const totalRevenueNum = Number(totalRevenue);
    const netProfitEGP = totalRevenueNum - tokenCostEGP;

    // Revenue by plan - use subscriptions to include manually activated ones
    const subscriptionsWithPlans = await prisma.subscription.findMany({
      where: {
        createdAt: { gte: startDate },
        company: excludeOwnApiCompanies,
      },
      include: {
        plan: {
          select: {
            name: true
          }
        }
      }
    });

    // Calculate revenue by plan from subscriptions
    const planMap = { BASIC: 0, PRO: 0, ENTERPRISE: 0 };
    const planCount = { BASIC: 0, PRO: 0, ENTERPRISE: 0 };

    for (const sub of subscriptionsWithPlans) {
      const planName = sub.plan?.name?.toUpperCase() || 'OTHER';
      const amount = Number(sub.amount) || 0;
      
      if (planName.includes('BASIC')) {
        planMap.BASIC += amount;
        planCount.BASIC += 1;
      } else if (planName.includes('PRO')) {
        planMap.PRO += amount;
        planCount.PRO += 1;
      } else if (planName.includes('ENTERPRISE')) {
        planMap.ENTERPRISE += amount;
        planCount.ENTERPRISE += 1;
      }
    }

    const planRevenue = [];
    for (const [plan, revenue] of Object.entries(planMap)) {
      if (revenue > 0 || planCount[plan] > 0) {
        planRevenue.push({ plan, revenue, count: planCount[plan] });
      }
    }

    // Monthly revenue (last 6 months) - use subscriptions to include manually activated ones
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

      const monthName = monthStart.toLocaleDateString('en-US', { month: 'short' });
      monthlyRevenue.push({
        month: monthName,
        revenue: Number(monthResult._sum.amount) || 0
      });
    }

    // Recent invoices (exclude companies with own API)
    const recentInvoices = await prisma.invoice.findMany({
      where: {
        createdAt: { gte: startDate },
        company: excludeOwnApiCompanies,
      },
      orderBy: { createdAt: 'desc' },
      take: 10,
      include: {
        company: { select: { name: true } }
      }
    });

    // Get tokens per company with REAL data (exclude companies with own API)
    const tokensPerCompanyRaw = await prisma.$queryRaw`
      SELECT 
        c.id as companyId,
        c.name as companyName,
        COALESCE(SUM(m.tokens), 0) as totalTokens,
        COUNT(m.id) as messageCount
      FROM companies c
      LEFT JOIN conversations conv ON conv.companyId = c.id
      LEFT JOIN messages m ON m.conversationId = conv.id AND m.role = 'ASSISTANT' AND m.createdAt >= ${startDate}
      WHERE (c.openaiApiKey IS NULL OR c.openaiApiKey = '') AND c.hideSubscriptions != TRUE
      GROUP BY c.id, c.name
      HAVING totalTokens > 0 OR messageCount > 0
      ORDER BY totalTokens DESC
      LIMIT 50
    `;
    
    // Convert BigInt to Number
    const tokensPerCompany = tokensPerCompanyRaw.map(row => ({
      companyId: row.companyId,
      companyName: row.companyName,
      totalTokens: toNumber(row.totalTokens),
      messageCount: toNumber(row.messageCount)
    }));

    // Get visitor statistics
    const visitorStats = await visitorService.getVisitorStats(days);

    // Store/E-commerce statistics
    // Get all ecommerce companies (businessType = 'ecommerce')
    const ecommerceCompanies = await prisma.company.findMany({
      where: {
        businessType: 'ecommerce',
        isActive: true,
      },
      select: {
        id: true,
        plan: true,
        subscriptionEndDate: true,
        trialEndDate: true,
      }
    });

    // Count total stores
    const totalStores = ecommerceCompanies.length;

    // Count stores with active subscriptions (not trial and not expired)
    const activeStoreSubscriptions = await prisma.subscription.count({
      where: {
        status: 'ACTIVE',
        company: {
          businessType: 'ecommerce',
          isActive: true,
        }
      }
    });

    // Count free stores (trial or no active subscription)
    const freeStores = ecommerceCompanies.filter(company => {
      const now = new Date();
      const hasActiveSubscription = company.subscriptionEndDate && new Date(company.subscriptionEndDate) > now;
      const isTrial = company.plan === 'TRIAL' && company.trialEndDate && new Date(company.trialEndDate) > now;
      return !hasActiveSubscription || isTrial;
    }).length;

    // Calculate total sales from orders for ecommerce companies
    const storeSalesResult = await prisma.order.aggregate({
      where: {
        company: {
          businessType: 'ecommerce',
          isActive: true,
        },
        status: { not: 'CANCELLED' },
        createdAt: { gte: startDate },
      },
      _sum: { total: true }
    });

    const totalStoreSales = toNumber(storeSalesResult._sum.total) || 0;

    // Get store subscriptions revenue (subscriptions for ecommerce companies)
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

    const storeSubscriptionsRevenue = toNumber(storeSubscriptionsRevenueResult._sum.amount) || 0;

    res.json({
      success: true,
      data: {
        totalRevenue: toNumber(totalRevenue),
        totalRevenueEGP: toNumber(totalRevenue),
        totalSubscriptions: toNumber(totalSubscriptions),
        activeSubscriptions: toNumber(activeSubscriptions),
        expiredSubscriptions: toNumber(expiredSubscriptions),
        revenueByPlan: planRevenue,
        monthlyRevenue,
        recentInvoices: recentInvoices.map(inv => ({
          id: inv.id,
          companyName: inv.company?.name || 'Unknown',
          amount: toNumber(inv.amount),
          status: inv.status,
          createdAt: inv.createdAt
        })),
        // Token & Cost data (using REAL data from OpenAI API)
        tokenStats: {
          totalTokens: toNumber(totalTokens),
          totalPromptTokens: toNumber(totalPromptTokens),
          totalCompletionTokens: toNumber(totalCompletionTokens),
          totalMessages: toNumber(totalMessages),
          tokenCostUSD: tokenCostUSD.toFixed(4),
          tokenCostEGP: tokenCostEGP.toFixed(2),
          netProfitEGP: netProfitEGP.toFixed(2),
          exchangeRate: USD_TO_EGP,
          tokensPerCompany
        },
        // Visitor statistics
        visitorStats: {
          totalVisitors: visitorStats.totalVisitors,
          uniqueVisitors: visitorStats.uniqueVisitors,
          activeVisitors: visitorStats.activeVisitors,
          visitorsPerDay: visitorStats.visitorsPerDay,
          deviceDistribution: visitorStats.deviceDistribution,
          browserDistribution: visitorStats.browserDistribution,
          topPaths: visitorStats.topPaths
        },
        // Store/E-commerce statistics
        storeStats: {
          totalStores,
          activeStoreSubscriptions,
          freeStores,
          totalStoreSales,
          storeSubscriptionsRevenue
        }
      }
    });
  } catch (error) {
    next(error);
  }
});

export default router;

