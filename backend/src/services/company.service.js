/**
 * ===========================================
 * Company Service
 * ===========================================
 */

import { prisma } from '../config/database.js';
import { logger } from '../config/logger.js';
import { AppError } from '../middleware/errorHandler.js';
import { generateSlug, parsePagination, paginatedResponse } from '../utils/helpers.js';
import { aiService } from './ai.service.js';

class CompanyService {
  /**
   * Create a new company
   */
  async create(data, userId) {
    const slug = generateSlug(data.name);

    const company = await prisma.company.create({
      data: {
        name: data.name,
        slug,
        industry: data.industry,
        description: data.description,
        email: data.email,
        phone: data.phone,
        website: data.website,
        address: data.address,
        city: data.city,
        country: data.country,
        timezone: data.timezone || 'UTC',
        businessHours: data.businessHours,
      },
    });

    // Log activity
    await prisma.activityLog.create({
      data: {
        userId,
        companyId: company.id,
        action: 'COMPANY_CREATED',
        entity: 'company',
        entityId: company.id,
        details: JSON.stringify({ name: company.name }),
      },
    });

    logger.info(`Company created: ${company.name} (${company.id})`);

    return company;
  }

  /**
   * Get company by ID
   */
  async getById(id) {
    const company = await prisma.company.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            users: true,
            knowledgeBase: true,
            conversations: true,
            products: true,
            channels: true,
          },
        },
      },
    });

    if (!company) {
      throw new AppError('Company not found', 404, 'NOT_FOUND');
    }

    return company;
  }

  /**
   * Get company by slug
   */
  async getBySlug(slug) {
    const company = await prisma.company.findUnique({
      where: { slug },
    });

    if (!company) {
      throw new AppError('Company not found', 404, 'NOT_FOUND');
    }

    return company;
  }

  /**
   * List all companies (admin only)
   */
  async list(query) {
    const { page, limit, skip } = parsePagination(query);
    const { search, industry, plan, isActive } = query;

    const where = {};

    if (search) {
      where.OR = [
        { name: { contains: search } },
        { email: { contains: search } },
      ];
    }

    if (industry) {
      where.industry = industry;
    }

    if (plan) {
      where.plan = plan;
    }

    if (isActive !== undefined) {
      where.isActive = isActive === 'true';
    }

    const [companies, total] = await prisma.$transaction([
      prisma.company.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          _count: {
            select: {
              users: true,
              conversations: true,
            },
          },
        },
      }),
      prisma.company.count({ where }),
    ]);

    return paginatedResponse(companies, total, { page, limit });
  }

  /**
   * Update company
   */
  async update(id, data, userId) {
    // Check if company exists
    await this.getById(id);

    // Update company
    const company = await prisma.company.update({
      where: { id },
      data: {
        ...(data.name && { name: data.name }),
        ...(data.industry !== undefined && { industry: data.industry }),
        ...(data.description !== undefined && { description: data.description }),
        ...(data.logo !== undefined && { logo: data.logo }),
        ...(data.email !== undefined && { email: data.email }),
        ...(data.phone !== undefined && { phone: data.phone }),
        ...(data.website !== undefined && { website: data.website }),
        ...(data.address !== undefined && { address: data.address }),
        ...(data.city !== undefined && { city: data.city }),
        ...(data.country !== undefined && { country: data.country }),
        ...(data.timezone !== undefined && { timezone: data.timezone }),
        ...(data.businessHours !== undefined && { businessHours: data.businessHours }),
        ...(data.isActive !== undefined && { isActive: data.isActive }),
        ...(data.plan !== undefined && { plan: data.plan }),
        ...(data.knowledgeBaseLimit !== undefined && { knowledgeBaseLimit: parseInt(data.knowledgeBaseLimit) }),
        ...(data.botEnabled !== undefined && { botEnabled: data.botEnabled }),
      },
    });

    // Log activity
    await prisma.activityLog.create({
      data: {
        userId,
        companyId: id,
        action: 'COMPANY_UPDATED',
        entity: 'company',
        entityId: id,
        details: JSON.stringify(data),
      },
    });

    return company;
  }

  /**
   * Update AI settings
   */
  async updateAISettings(id, data, userId) {
    // Determine if company uses own OpenAI API key
    let hasOwnApiKey = false;
    if (data.openaiApiKey !== undefined) {
      hasOwnApiKey = data.openaiApiKey !== null && data.openaiApiKey.trim() !== '';
    } else {
      // Check existing API key if not being updated
      const existingCompany = await prisma.company.findUnique({
        where: { id },
        select: { openaiApiKey: true }
      });
      hasOwnApiKey = !!(existingCompany?.openaiApiKey && existingCompany.openaiApiKey.trim() !== '');
    }

    // إذا كان botGoalType = 'sales'، قم بتعيين businessType إلى 'ecommerce' تلقائياً
    let businessTypeToUpdate = data.businessType;
    if (data.botGoalType === 'sales') {
      businessTypeToUpdate = 'ecommerce';
    }

    const updateData = {
      ...(data.openaiApiKey !== undefined && { openaiApiKey: data.openaiApiKey || null }),
      ...(data.aiModel !== undefined && { aiModel: data.aiModel }),
      ...(data.aiTemperature !== undefined && { aiTemperature: data.aiTemperature }),
      ...(data.aiMaxTokens !== undefined && { aiMaxTokens: data.aiMaxTokens }),
      ...(data.aiMemoryEnabled !== undefined && { aiMemoryEnabled: data.aiMemoryEnabled }),
      ...(data.systemPrompt !== undefined && { systemPrompt: data.systemPrompt }),
      // New AI Settings Fields
      ...(data.botName !== undefined && { botName: data.botName }),
      ...(data.botDescription !== undefined && { botDescription: data.botDescription }),
      ...(businessTypeToUpdate !== undefined && { businessType: businessTypeToUpdate }),
      ...(data.businessCategory !== undefined && { businessCategory: data.businessCategory }),
      ...(data.botGoalType !== undefined && { botGoalType: data.botGoalType }),
      ...(data.botGoal !== undefined && { botGoal: data.botGoal }),
      ...(data.botLanguages !== undefined && { botLanguages: JSON.stringify(data.botLanguages) }),
      ...(data.botLanguageStyle !== undefined && { botLanguageStyle: data.botLanguageStyle }),
      ...(data.enableAudioReceive !== undefined && { enableAudioReceive: data.enableAudioReceive }),
      ...(data.enableSpeechToText !== undefined && { enableSpeechToText: data.enableSpeechToText }),
      ...(data.enableAudioResponses !== undefined && { enableAudioResponses: data.enableAudioResponses }),
      ...(data.voiceEnabled !== undefined && { voiceEnabled: data.voiceEnabled }),
      ...(data.isAIConfigured !== undefined && { isAIConfigured: data.isAIConfigured }),
    };

    // Auto-hide subscriptions if company uses own OpenAI API key
    // Show subscriptions if API key is removed
    if (hasOwnApiKey) {
      updateData.hideSubscriptions = true;
    } else if (data.openaiApiKey !== undefined && !hasOwnApiKey) {
      // Only reset if explicitly removing the API key
      updateData.hideSubscriptions = false;
    }

    const company = await prisma.company.update({
      where: { id },
      data: updateData,
    });

    // Clear AI client cache to apply new settings
    aiService.clearClientCache(id);

    // Log activity
    await prisma.activityLog.create({
      data: {
        userId,
        companyId: id,
        action: 'AI_SETTINGS_UPDATED',
        entity: 'company',
        entityId: id,
        details: JSON.stringify({ ...data, openaiApiKey: data.openaiApiKey ? '***' : undefined }),
      },
    });

    return company;
  }

  /**
   * Delete company
   */
  async delete(id, userId) {
    // Check if company exists
    await this.getById(id);

    // Delete company (cascade will handle related records)
    await prisma.company.delete({
      where: { id },
    });

    // Log activity (without companyId since it's deleted)
    await prisma.activityLog.create({
      data: {
        userId,
        action: 'COMPANY_DELETED',
        entity: 'company',
        entityId: id,
      },
    });

    logger.info(`Company deleted: ${id}`);
  }

  /**
   * Get company statistics
   */
  async getStats(id) {
    const [
      totalConversations,
      totalMessages,
      activeConversations,
      knowledgeBaseCount,
      productCount,
      recentMessages,
    ] = await prisma.$transaction([
      prisma.conversation.count({ where: { companyId: id } }),
      prisma.message.count({
        where: { conversation: { companyId: id } },
      }),
      prisma.conversation.count({
        where: { companyId: id, status: 'ACTIVE' },
      }),
      prisma.knowledgeBase.count({ where: { companyId: id } }),
      prisma.product.count({ where: { companyId: id } }),
      prisma.message.findMany({
        where: { conversation: { companyId: id } },
        orderBy: { createdAt: 'desc' },
        take: 10,
        include: {
          conversation: {
            select: {
              userIdentifier: true,
              channelType: true,
            },
          },
        },
      }),
    ]);

    // Get messages by day (last 7 days)
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    const messagesByDay = await prisma.$queryRaw`
      SELECT DATE(created_at) as date, COUNT(*) as count
      FROM messages m
      JOIN conversations c ON m.conversation_id = c.id
      WHERE c.company_id = ${id}
        AND m.created_at >= ${sevenDaysAgo}
      GROUP BY DATE(created_at)
      ORDER BY date ASC
    `;

    return {
      totalConversations,
      totalMessages,
      activeConversations,
      knowledgeBaseCount,
      productCount,
      recentMessages,
      messagesByDay,
    };
  }

  /**
   * Upload company logo
   */
  async uploadLogo(id, filename) {
    const company = await prisma.company.update({
      where: { id },
      data: { logo: `/uploads/logos/${filename}` },
    });

    return company;
  }

  /**
   * Update WooCommerce settings
   */
  async updateWooCommerceSettings(id, data, userId) {
    const company = await prisma.company.update({
      where: { id },
      data: {
        wooStoreUrl: data.wooStoreUrl || null,
        wooConsumerKey: data.wooConsumerKey || null,
        wooConsumerSecret: data.wooConsumerSecret || null,
        wooConnected: false, // Will be set to true after successful test
      },
    });

    // Log activity
    await prisma.activityLog.create({
      data: {
        userId,
        companyId: id,
        action: 'WOOCOMMERCE_SETTINGS_UPDATED',
        entity: 'company',
        entityId: id,
        details: JSON.stringify({ wooStoreUrl: data.wooStoreUrl }),
      },
    });

    return company;
  }

  /**
   * Test WooCommerce connection
   */
  async testWooCommerceConnection(id) {
    const company = await this.getById(id);

    if (!company.wooStoreUrl || !company.wooConsumerKey || !company.wooConsumerSecret) {
      throw new AppError('WooCommerce credentials not configured', 400, 'WOOCOMMERCE_NOT_CONFIGURED');
    }

    try {
      // Build WooCommerce API URL
      const baseUrl = company.wooStoreUrl.replace(/\/$/, '');
      const url = `${baseUrl}/wp-json/wc/v3/products?per_page=1`;

      // Create auth string
      const auth = Buffer.from(`${company.wooConsumerKey}:${company.wooConsumerSecret}`).toString('base64');

      const response = await fetch(url, {
        headers: {
          'Authorization': `Basic ${auth}`,
        },
      });

      if (!response.ok) {
        throw new Error(`WooCommerce API returned ${response.status}`);
      }

      // Update connection status
      await prisma.company.update({
        where: { id },
        data: { wooConnected: true },
      });

      return { connected: true, message: 'Connection successful' };
    } catch (error) {
      // Update connection status
      await prisma.company.update({
        where: { id },
        data: { wooConnected: false },
      });

      logger.error(`WooCommerce connection test failed for company ${id}: ${error.message}`);
      throw new AppError(`WooCommerce connection failed: ${error.message}`, 400, 'WOOCOMMERCE_CONNECTION_FAILED');
    }
  }

  /**
   * Sync products from WooCommerce
   */
  async syncWooCommerceProducts(id, userId) {
    const company = await this.getById(id);

    if (!company.wooConnected) {
      throw new AppError('WooCommerce not connected. Please test connection first.', 400, 'WOOCOMMERCE_NOT_CONNECTED');
    }

    try {
      const baseUrl = company.wooStoreUrl.replace(/\/$/, '');
      const auth = Buffer.from(`${company.wooConsumerKey}:${company.wooConsumerSecret}`).toString('base64');

      // Fetch all products (paginated)
      let page = 1;
      let allProducts = [];
      let hasMore = true;

      while (hasMore) {
        const url = `${baseUrl}/wp-json/wc/v3/products?per_page=100&page=${page}`;
        const response = await fetch(url, {
          headers: {
            'Authorization': `Basic ${auth}`,
          },
        });

        if (!response.ok) {
          throw new Error(`Failed to fetch products: ${response.status}`);
        }

        const products = await response.json();
        
        if (products.length === 0) {
          hasMore = false;
        } else {
          allProducts = allProducts.concat(products);
          page++;
        }

        // Safety limit
        if (page > 50) break;
      }

      // Upsert products
      let syncedCount = 0;
      for (const wooProduct of allProducts) {
        await prisma.product.upsert({
          where: {
            companyId_externalId: {
              companyId: id,
              externalId: String(wooProduct.id),
            },
          },
          create: {
            companyId: id,
            externalId: String(wooProduct.id),
            title: wooProduct.name,
            description: wooProduct.description?.replace(/<[^>]*>/g, '') || '',
            price: parseFloat(wooProduct.price) || 0,
            currency: 'USD',
            image: wooProduct.images?.[0]?.src || null,
            category: wooProduct.categories?.[0]?.name || null,
            inStock: wooProduct.stock_status === 'instock',
            metadata: {
              sku: wooProduct.sku,
              short_description: wooProduct.short_description,
              permalink: wooProduct.permalink,
            },
          },
          update: {
            title: wooProduct.name,
            description: wooProduct.description?.replace(/<[^>]*>/g, '') || '',
            price: parseFloat(wooProduct.price) || 0,
            image: wooProduct.images?.[0]?.src || null,
            category: wooProduct.categories?.[0]?.name || null,
            inStock: wooProduct.stock_status === 'instock',
            metadata: {
              sku: wooProduct.sku,
              short_description: wooProduct.short_description,
              permalink: wooProduct.permalink,
            },
          },
        });
        syncedCount++;
      }

      // Update last sync time
      await prisma.company.update({
        where: { id },
        data: { wooLastSync: new Date() },
      });

      // Log activity
      await prisma.activityLog.create({
        data: {
          userId,
          companyId: id,
          action: 'WOOCOMMERCE_SYNC',
          entity: 'product',
          details: JSON.stringify({ syncedCount }),
        },
      });

      logger.info(`WooCommerce sync completed for company ${id}: ${syncedCount} products`);

      return { syncedCount, lastSync: new Date() };
    } catch (error) {
      logger.error(`WooCommerce sync failed for company ${id}: ${error.message}`);
      throw new AppError(`WooCommerce sync failed: ${error.message}`, 400, 'WOOCOMMERCE_SYNC_FAILED');
    }
  }
}

export const companyService = new CompanyService();

