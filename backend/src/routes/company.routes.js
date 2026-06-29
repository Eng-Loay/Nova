/**
 * ===========================================
 * Company Routes
 * ===========================================
 */

import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { companyService } from '../services/company.service.js';
import { authenticate, authorize, verifyCompanyAccess, isSuperAdmin } from '../middleware/auth.js';
import { validate, createCompanyValidation, updateCompanyValidation, idParam, paginationQuery } from '../middleware/validate.js';
import { ROLES } from '../config/constants.js';
import { cleanSubdomain, validateSubdomain } from '../utils/helpers.js';
import { prisma } from '../config/database.js';

const router = Router();

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: './uploads/logos',
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `${uuidv4()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
  fileFilter: (req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type'), false);
    }
  },
});

/**
 * GET /api/v1/companies/check-subdomain/:subdomain
 * Check if subdomain is available
 */
router.get('/check-subdomain/:subdomain', async (req, res, next) => {
  try {
    const { subdomain } = req.params;
    
    // Clean the subdomain
    const cleaned = cleanSubdomain(subdomain);
    
    if (!cleaned) {
      return res.json({
        success: false,
        available: false,
        error: 'Invalid subdomain format'
      });
    }
    
    // Validate subdomain
    const validation = validateSubdomain(cleaned);
    if (!validation.valid) {
      return res.json({
        success: false,
        available: false,
        error: validation.error
      });
    }
    
    // Check if subdomain exists
    const existing = await prisma.company.findUnique({
      where: { slug: cleaned },
      select: { id: true }
    });
    
    res.json({
      success: true,
      available: !existing,
      subdomain: cleaned
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/companies/exists/:slug
 * Check if company exists by slug (public endpoint for middleware)
 */
router.get('/exists/:slug', async (req, res, next) => {
  try {
    const { slug } = req.params;
    
    if (!slug || slug.trim() === '') {
      return res.json({
        success: true,
        exists: false
      });
    }
    
    // Check if company exists
    const company = await prisma.company.findUnique({
      where: { slug: slug.trim().toLowerCase() },
      select: { id: true, slug: true }
    });
    
    res.json({
      success: true,
      exists: !!company
    });
  } catch (error) {
    // On error, return false (fail open)
    res.json({
      success: true,
      exists: false
    });
  }
});

/**
 * GET /api/v1/companies/is-store/:slug
 * Check if company is a store (has products) - for subdomain redirects
 */
router.get('/is-store/:slug', async (req, res, next) => {
  try {
    const { slug } = req.params;
    
    if (!slug || slug.trim() === '') {
      return res.json({
        success: true,
        isStore: false
      });
    }
    
    // Check if company exists and has products
    const company = await prisma.company.findUnique({
      where: { slug: slug.trim().toLowerCase() },
      select: { 
        id: true,
        products: {
          select: { id: true },
          take: 1 // Just check if at least one product exists
        }
      }
    });
    
    const isStore = !!company && company.products.length > 0;
    
    res.json({
      success: true,
      isStore: isStore
    });
  } catch (error) {
    // On error, return false (fail open)
    res.json({
      success: true,
      isStore: false
    });
  }
});

/**
 * GET /api/v1/companies
 * List all companies (Super Admin only)
 */
router.get('/', authenticate, isSuperAdmin, paginationQuery, validate, async (req, res, next) => {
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
 * GET /api/v1/companies/admin/all
 * Get all companies with subscription data for admin dashboard with REAL counts
 */
router.get('/admin/all', authenticate, isSuperAdmin, async (req, res, next) => {
  try {
    const { search, plan, businessType, page = 1, limit = 50 } = req.query;
    const { prisma } = await import('../config/database.js');
    const skip = (parseInt(page) - 1) * parseInt(limit);

    const where = {};
    
    // Handle search
    if (search) {
      where.OR = [
        { name: { contains: search } },
        { email: { contains: search } }
      ];
    }
    
    if (plan) {
      where.plan = plan;
    }
    
    // Filter by business type (AI vs Store)
    if (businessType) {
      if (businessType === 'ai') {
        // AI companies: businessType is null or not 'ecommerce'
        if (where.OR) {
          // If search exists, combine with AND
          where.AND = [
            { OR: where.OR },
            {
              OR: [
                { businessType: null },
                { businessType: { not: 'ecommerce' } }
              ]
            }
          ];
          delete where.OR;
        } else {
          where.OR = [
            { businessType: null },
            { businessType: { not: 'ecommerce' } }
          ];
        }
      } else if (businessType === 'ecommerce') {
        // Store companies: businessType is 'ecommerce'
        where.businessType = 'ecommerce';
      }
    }

    // Get companies with REAL conversation counts
    const [companies, total] = await Promise.all([
      prisma.company.findMany({
        where,
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          plan: true,
          logo: true,
          industry: true,
          website: true,
          messagesUsed: true,
          messageLimit: true,
          isActive: true,
          botEnabled: true,
          subscriptionStartDate: true,
          subscriptionEndDate: true,
          trialStartDate: true,
          trialEndDate: true,
          createdAt: true,
          subscriptions: {
            where: { status: 'ACTIVE' },
            include: { plan: true },
            take: 1,
            orderBy: { createdAt: 'desc' }
          },
          _count: {
            select: {
              users: true,
              conversations: true
            }
          }
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: parseInt(limit)
      }),
      prisma.company.count({ where })
    ]);

    // Enrich with real conversation and message counts
    const enrichedCompanies = await Promise.all(companies.map(async (company) => {
      // Get REAL conversation count
      const conversationCount = await prisma.conversation.count({
        where: { companyId: company.id }
      });
      
      // Get REAL messages used (count assistant messages)
      const realMessagesUsed = await prisma.message.count({
        where: {
          role: 'ASSISTANT',
          conversation: { companyId: company.id }
        }
      });

      // Update company's messagesUsed if different
      if (realMessagesUsed !== company.messagesUsed) {
        await prisma.company.update({
          where: { id: company.id },
          data: { messagesUsed: realMessagesUsed }
        });
      }

      // Get message limit from active subscription plan
      let messageLimit = company.messageLimit;
      if (company.subscriptions.length > 0 && company.subscriptions[0].plan) {
        messageLimit = company.subscriptions[0].plan.messageLimit;
      }

      return {
        ...company,
        messagesUsed: realMessagesUsed,
        messageLimit: messageLimit,
        _count: {
          ...company._count,
          conversations: conversationCount
        }
      };
    }));

    res.json({
      success: true,
      data: enrichedCompanies,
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
 * POST /api/v1/companies
 * Create a new company
 */
router.post('/', authenticate, authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN), createCompanyValidation, validate, async (req, res, next) => {
  try {
    const company = await companyService.create(req.body, req.user.id);

    res.status(201).json({
      success: true,
      message: 'Company created',
      data: company,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/companies/current
 * Get current user's company
 */
router.get('/current', authenticate, async (req, res, next) => {
  try {
    if (!req.user.companyId) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NO_COMPANY',
          message: 'User has no company',
        },
      });
    }

    const company = await companyService.getById(req.user.companyId);

    res.json({
      success: true,
      data: company,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/companies/:id
 * Get company by ID
 */
router.get('/:id', authenticate, verifyCompanyAccess, idParam, validate, async (req, res, next) => {
  try {
    const company = await companyService.getById(req.params.id);

    res.json({
      success: true,
      data: company,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/v1/companies/:id
 * Update company
 */
router.put('/:id', authenticate, verifyCompanyAccess, idParam, updateCompanyValidation, validate, async (req, res, next) => {
  try {
    const company = await companyService.update(req.params.id, req.body, req.user.id);

    res.json({
      success: true,
      message: 'Company updated',
      data: company,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/v1/companies/:id/ai-settings
 * Update AI settings
 */
router.put('/:id/ai-settings', authenticate, verifyCompanyAccess, idParam, validate, async (req, res, next) => {
  try {
    const company = await companyService.updateAISettings(req.params.id, req.body, req.user.id);

    res.json({
      success: true,
      message: 'AI settings updated',
      data: company,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/companies/:id/logo
 * Upload company logo
 */
router.post('/:id/logo', authenticate, verifyCompanyAccess, idParam, validate, upload.single('logo'), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'NO_FILE',
          message: 'No file uploaded',
        },
      });
    }

    const company = await companyService.uploadLogo(req.params.id, req.file.filename);

    res.json({
      success: true,
      message: 'Logo uploaded',
      data: { logo: company.logo },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/companies/:id/stats
 * Get company statistics
 */
router.get('/:id/stats', authenticate, verifyCompanyAccess, idParam, validate, async (req, res, next) => {
  try {
    const stats = await companyService.getStats(req.params.id);

    res.json({
      success: true,
      data: stats,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /api/v1/companies/:id
 * Delete company (Super Admin only)
 */
router.delete('/:id', authenticate, isSuperAdmin, idParam, validate, async (req, res, next) => {
  try {
    await companyService.delete(req.params.id, req.user.id);

    res.json({
      success: true,
      message: 'Company deleted',
    });
  } catch (error) {
    next(error);
  }
});

// ===========================================
// WooCommerce Routes
// ===========================================

/**
 * PUT /api/v1/companies/:id/woocommerce
 * Update WooCommerce settings
 */
router.put('/:id/woocommerce', authenticate, verifyCompanyAccess, idParam, validate, async (req, res, next) => {
  try {
    const company = await companyService.updateWooCommerceSettings(req.params.id, req.body, req.user.id);

    res.json({
      success: true,
      message: 'WooCommerce settings updated',
      data: {
        wooStoreUrl: company.wooStoreUrl,
        wooConnected: company.wooConnected,
        wooLastSync: company.wooLastSync,
      },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/companies/:id/woocommerce/test
 * Test WooCommerce connection
 */
router.post('/:id/woocommerce/test', authenticate, verifyCompanyAccess, idParam, validate, async (req, res, next) => {
  try {
    const result = await companyService.testWooCommerceConnection(req.params.id);

    res.json({
      success: true,
      message: 'WooCommerce connection successful',
      data: result,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/companies/:id/woocommerce/sync
 * Sync products from WooCommerce
 */
router.post('/:id/woocommerce/sync', authenticate, verifyCompanyAccess, idParam, validate, async (req, res, next) => {
  try {
    const result = await companyService.syncWooCommerceProducts(req.params.id, req.user.id);

    res.json({
      success: true,
      message: `Successfully synced ${result.syncedCount} products from WooCommerce`,
      data: result,
    });
  } catch (error) {
    next(error);
  }
});

// ===========================================
// External API Routes
// ===========================================

/**
 * PUT /api/v1/companies/:id/external-api
 * Update external API settings
 */
router.put('/:id/external-api', authenticate, verifyCompanyAccess, idParam, validate, async (req, res, next) => {
  try {
    const { externalApiUrl, externalApiKey } = req.body;
    
    const { prisma } = await import('../config/database.js');
    
    const company = await prisma.company.update({
      where: { id: req.params.id },
      data: {
        externalApiUrl: externalApiUrl || null,
        externalApiKey: externalApiKey || null,
        hideSubscriptions: externalApiUrl ? true : false, // Auto-hide subscriptions if API URL is set
      }
    });

    res.json({
      success: true,
      message: 'External API settings updated',
      data: {
        externalApiUrl: company.externalApiUrl,
        hideSubscriptions: company.hideSubscriptions,
      },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/companies/:id/external-api
 * Get external API settings
 */
router.get('/:id/external-api', authenticate, verifyCompanyAccess, idParam, validate, async (req, res, next) => {
  try {
    const { prisma } = await import('../config/database.js');
    
    const company = await prisma.company.findUnique({
      where: { id: req.params.id },
      select: {
        externalApiUrl: true,
        openaiApiKey: true,
        hideSubscriptions: true,
      }
    });

    if (!company) {
      return res.status(404).json({
        success: false,
        error: { message: 'Company not found' }
      });
    }

    // Auto-hide subscriptions if company has OpenAI API key
    const hasOpenaiApiKey = !!company.openaiApiKey && company.openaiApiKey.trim() !== '';
    const shouldHideSubscriptions = company.hideSubscriptions || hasOpenaiApiKey;

    res.json({
      success: true,
      data: {
        externalApiUrl: company.externalApiUrl,
        hasOpenaiApiKey: hasOpenaiApiKey,
        hideSubscriptions: shouldHideSubscriptions,
        hasExternalApi: !!company.externalApiUrl,
      },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/companies/:id/shipping
 * Get shipping settings
 */
router.get('/:id/shipping', authenticate, verifyCompanyAccess, idParam, validate, async (req, res, next) => {
  try {
    const { prisma } = await import('../config/database.js');
    
    const company = await prisma.company.findUnique({
      where: { id: req.params.id },
      select: {
        shippingSettings: true,
      }
    });

    if (!company) {
      return res.status(404).json({
        success: false,
        error: { message: 'Company not found' }
      });
    }

    // Parse shipping settings
    let shippingSettings = null;
    if (company.shippingSettings) {
      try {
        shippingSettings = typeof company.shippingSettings === 'string' 
          ? JSON.parse(company.shippingSettings) 
          : company.shippingSettings;
      } catch (e) {
        shippingSettings = null;
      }
    }

    res.json({
      success: true,
      data: shippingSettings || {
        type: 'fixed',
        fixedPrice: 0,
        defaultPrice: 0,
        governorates: []
      },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/v1/companies/:id/shipping
 * Update shipping settings
 */
router.put('/:id/shipping', authenticate, verifyCompanyAccess, idParam, validate, async (req, res, next) => {
  try {
    const { type, fixedPrice, defaultPrice, governorates } = req.body;
    const { prisma } = await import('../config/database.js');
    
    // Validate type
    if (!type || !['fixed', 'governorate'].includes(type)) {
      return res.status(400).json({
        success: false,
        error: { message: 'Invalid shipping type. Must be "fixed" or "governorate"' }
      });
    }

    // Build shipping settings object
    const shippingSettings = {
      type,
      fixedPrice: parseFloat(fixedPrice) || 0,
      defaultPrice: parseFloat(defaultPrice) || 0,
      governorates: Array.isArray(governorates) ? governorates.map(g => ({
        name: g.name,
        price: parseFloat(g.price) || 0
      })) : []
    };

    const company = await prisma.company.update({
      where: { id: req.params.id },
      data: {
        shippingSettings: JSON.stringify(shippingSettings),
      }
    });

    res.json({
      success: true,
      message: 'Shipping settings updated successfully',
      messageAr: 'تم تحديث إعدادات الشحن بنجاح',
      data: shippingSettings,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/companies/:id/paymob
 * Get Paymob payment configuration
 */
router.get('/:id/paymob', authenticate, verifyCompanyAccess, idParam, validate, async (req, res, next) => {
  try {
    const { prisma } = await import('../config/database.js');
    const config = await prisma.paymobPaymentConfig.findUnique({
      where: { companyId: req.params.id },
    });

    if (!config) {
      return res.json({
        success: true,
        data: {
          isActive: false,
          environment: 'test',
        },
      });
    }

    // Mask sensitive keys for display
    const maskedConfig = {
      ...config,
      apiKey: config.apiKey ? `${config.apiKey.substring(0, 10)}...` : null,
      secretKey: config.secretKey ? `${config.secretKey.substring(0, 10)}...` : null,
      publicKey: config.publicKey ? `${config.publicKey.substring(0, 10)}...` : null,
    };

    res.json({
      success: true,
      data: maskedConfig,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/v1/companies/:id/paymob
 * Update or create Paymob payment configuration
 */
router.put('/:id/paymob', authenticate, verifyCompanyAccess, idParam, validate, async (req, res, next) => {
  try {
    const { prisma } = await import('../config/database.js');
    const { apiKey, secretKey, publicKey, integrationId, environment, isActive } = req.body;
    const iframeId = req.body.iframeId != null ? String(req.body.iframeId).trim() || null : undefined;

    // Validate environment
    if (environment && !['test', 'live'].includes(environment)) {
      return res.status(400).json({
        success: false,
        error: { message: 'Environment must be either "test" or "live"' },
      });
    }

    // Check if config exists
    const existingConfig = await prisma.paymobPaymentConfig.findUnique({
      where: { companyId: req.params.id },
    });

    let config;
    if (existingConfig) {
      // Update existing config - only update keys if new values are provided (not empty and not masked)
      const updateData = {
        integrationId: integrationId !== undefined ? integrationId : existingConfig.integrationId,
        iframeId: iframeId !== undefined ? (iframeId || null) : existingConfig.iframeId,
        environment: environment || existingConfig.environment,
        isActive: isActive !== undefined ? isActive : existingConfig.isActive,
      };

      // Only update keys if new values are provided (not empty strings and not masked values)
      if (apiKey && apiKey.trim() !== '' && !apiKey.includes('...')) {
        updateData.apiKey = apiKey;
      }
      if (secretKey && secretKey.trim() !== '' && !secretKey.includes('...')) {
        updateData.secretKey = secretKey;
      }
      if (publicKey && publicKey.trim() !== '' && !publicKey.includes('...')) {
        updateData.publicKey = publicKey;
      }

      config = await prisma.paymobPaymentConfig.update({
        where: { companyId: req.params.id },
        data: updateData,
      });
    } else {
      // Create new config
      config = await prisma.paymobPaymentConfig.create({
        data: {
          companyId: req.params.id,
          apiKey: apiKey || null,
          secretKey: secretKey || null,
          publicKey: publicKey || null,
          integrationId: integrationId || null,
          iframeId: (iframeId != null && iframeId !== '') ? iframeId : null,
          environment: environment || 'test',
          isActive: isActive !== undefined ? isActive : false,
        },
      });
    }

    // Mask sensitive keys for response
    const maskedConfig = {
      ...config,
      apiKey: config.apiKey ? `${config.apiKey.substring(0, 10)}...` : null,
      secretKey: config.secretKey ? `${config.secretKey.substring(0, 10)}...` : null,
      publicKey: config.publicKey ? `${config.publicKey.substring(0, 10)}...` : null,
    };

    res.json({
      success: true,
      message: 'Paymob configuration updated successfully',
      messageAr: 'تم تحديث إعدادات Paymob بنجاح',
      data: maskedConfig,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/companies/:id/fawaterak
 * Get Fawaterak payment configuration
 */
router.get('/:id/fawaterak', authenticate, verifyCompanyAccess, idParam, validate, async (req, res, next) => {
  try {
    const { prisma } = await import('../config/database.js');
    const config = await prisma.fawaterakPaymentConfig.findUnique({
      where: { companyId: req.params.id },
    });

    if (!config) {
      return res.json({
        success: true,
        data: {
          isActive: false,
          environment: 'live',
        },
      });
    }

    // Mask sensitive keys for display
    const maskedConfig = {
      ...config,
      apiKey: config.apiKey ? `${config.apiKey.substring(0, 10)}...` : null,
      vendorKey: config.vendorKey ? `${config.vendorKey.substring(0, 10)}...` : null,
    };

    res.json({
      success: true,
      data: maskedConfig,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/v1/companies/:id/fawaterak
 * Update or create Fawaterak payment configuration
 */
router.put('/:id/fawaterak', authenticate, verifyCompanyAccess, idParam, validate, async (req, res, next) => {
  try {
    const { prisma } = await import('../config/database.js');
    const { apiKey, vendorKey, providerKey, environment, isActive } = req.body;

    // Validate environment
    if (environment && !['test', 'live'].includes(environment)) {
      return res.status(400).json({
        success: false,
        error: { message: 'Environment must be either "test" or "live"' },
      });
    }

    // Check if config exists
    const existingConfig = await prisma.fawaterakPaymentConfig.findUnique({
      where: { companyId: req.params.id },
    });

    let config;
    if (existingConfig) {
      // Update existing config - only update keys if new values are provided (not empty and not masked)
      const updateData = {
        providerKey: providerKey !== undefined ? providerKey : existingConfig.providerKey,
        environment: environment || existingConfig.environment,
        isActive: isActive !== undefined ? isActive : existingConfig.isActive,
      };

      // Only update keys if new values are provided (not empty strings and not masked values)
      if (apiKey && apiKey.trim() !== '' && !apiKey.includes('...')) {
        updateData.apiKey = apiKey;
      }
      if (vendorKey && vendorKey.trim() !== '' && !vendorKey.includes('...')) {
        updateData.vendorKey = vendorKey;
      }

      config = await prisma.fawaterakPaymentConfig.update({
        where: { companyId: req.params.id },
        data: updateData,
      });
    } else {
      // Create new config
      config = await prisma.fawaterakPaymentConfig.create({
        data: {
          companyId: req.params.id,
          apiKey: apiKey || null,
          vendorKey: vendorKey || null,
          providerKey: providerKey || 'FAWATERAK.20134',
          environment: environment || 'live',
          isActive: isActive !== undefined ? isActive : false,
        },
      });
    }

    // Mask sensitive keys for response
    const maskedConfig = {
      ...config,
      apiKey: config.apiKey ? `${config.apiKey.substring(0, 10)}...` : null,
      vendorKey: config.vendorKey ? `${config.vendorKey.substring(0, 10)}...` : null,
    };

    res.json({
      success: true,
      message: 'Fawaterak configuration updated successfully',
      messageAr: 'تم تحديث إعدادات Fawaterak بنجاح',
      data: maskedConfig,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/companies/:id/payment-gateway
 * Get active payment gateway preference for company
 */
router.get('/:id/payment-gateway', authenticate, verifyCompanyAccess, idParam, validate, async (req, res, next) => {
  try {
    const { prisma } = await import('../config/database.js');
    
    const paymobConfig = await prisma.paymobPaymentConfig.findUnique({
      where: { companyId: req.params.id },
    });

    const fawaterakConfig = await prisma.fawaterakPaymentConfig.findUnique({
      where: { companyId: req.params.id },
    });

    // Determine active gateway (first active one, or null if none)
    let activeGateway = null;
    if (paymobConfig?.isActive) {
      activeGateway = 'paymob';
    } else if (fawaterakConfig?.isActive) {
      activeGateway = 'fawaterak';
    }

    res.json({
      success: true,
      data: {
        activeGateway,
        paymob: {
          isConfigured: !!paymobConfig,
          isActive: paymobConfig?.isActive || false,
        },
        fawaterak: {
          isConfigured: !!fawaterakConfig,
          isActive: fawaterakConfig?.isActive || false,
        },
      },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/v1/companies/:id/payment-gateway
 * Set active payment gateway preference for company
 */
router.put('/:id/payment-gateway', authenticate, verifyCompanyAccess, idParam, validate, async (req, res, next) => {
  try {
    const { prisma } = await import('../config/database.js');
    const { gateway } = req.body; // 'paymob' or 'fawaterak'

    if (!['paymob', 'fawaterak'].includes(gateway)) {
      return res.status(400).json({
        success: false,
        error: { message: 'Gateway must be either "paymob" or "fawaterak"' },
      });
    }

    // Get both configs
    const paymobConfig = await prisma.paymobPaymentConfig.findUnique({
      where: { companyId: req.params.id },
    });

    const fawaterakConfig = await prisma.fawaterakPaymentConfig.findUnique({
      where: { companyId: req.params.id },
    });

    // Check if selected gateway is configured
    if (gateway === 'paymob' && !paymobConfig) {
      return res.status(400).json({
        success: false,
        error: { message: 'Paymob is not configured. Please configure it first.' },
      });
    }

    if (gateway === 'fawaterak' && !fawaterakConfig) {
      return res.status(400).json({
        success: false,
        error: { message: 'Fawaterak is not configured. Please configure it first.' },
      });
    }

    // Update active status for both gateways
    if (paymobConfig) {
      await prisma.paymobPaymentConfig.update({
        where: { companyId: req.params.id },
        data: { isActive: gateway === 'paymob' },
      });
    }

    if (fawaterakConfig) {
      await prisma.fawaterakPaymentConfig.update({
        where: { companyId: req.params.id },
        data: { isActive: gateway === 'fawaterak' },
      });
    }

    res.json({
      success: true,
      message: `Payment gateway set to ${gateway}`,
      messageAr: `تم تعيين بوابة الدفع إلى ${gateway === 'paymob' ? 'Paymob' : 'Fawaterak'}`,
      data: { activeGateway: gateway },
    });
  } catch (error) {
    next(error);
  }
});

export default router;

