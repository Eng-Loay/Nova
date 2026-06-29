/**
 * ===========================================
 * Website Routes
 * ===========================================
 * 
 * API routes for website builder functionality
 */

import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { v4 as uuidv4 } from 'uuid';
import { websiteService } from '../services/website.service.js';
import { authenticate, verifyCompanyAccess } from '../middleware/auth.js';

const router = Router();

// Ensure upload directories exist
const websiteUploadDir = './uploads/website';
const aboutImagesDir = './uploads/website/about';

[websiteUploadDir, aboutImagesDir].forEach(dir => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
});

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const type = req.query.type || 'hero';
    const dest = type === 'about' ? aboutImagesDir : websiteUploadDir;
    cb(null, dest);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `${uuidv4()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
  fileFilter: (req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/svg+xml'];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type. Allowed: jpg, png, gif, webp, svg'), false);
    }
  },
});

// ===========================================
// Authenticated Routes (Dashboard)
// ===========================================

/**
 * GET /api/v1/website/check
 * Check if current company has a website
 */
router.get('/check', authenticate, async (req, res, next) => {
  try {
    if (!req.user.companyId) {
      return res.status(400).json({
        success: false,
        error: { code: 'NO_COMPANY', message: 'User has no company' }
      });
    }

    const hasWebsite = await websiteService.hasWebsite(req.user.companyId);

    res.json({
      success: true,
      data: { hasWebsite },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/website/settings
 * Get website settings for current company (returns null if no website)
 */
router.get('/settings', authenticate, async (req, res, next) => {
  try {
    if (!req.user.companyId) {
      return res.status(400).json({
        success: false,
        error: { code: 'NO_COMPANY', message: 'User has no company' }
      });
    }

    const settings = await websiteService.getSettings(req.user.companyId);

    res.json({
      success: true,
      data: settings, // Can be null if no website exists
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/website/create
 * Create a new website for current company
 */
router.post('/create', authenticate, async (req, res, next) => {
  try {
    if (!req.user.companyId) {
      return res.status(400).json({
        success: false,
        error: { code: 'NO_COMPANY', message: 'User has no company' }
      });
    }

    // Check if website already exists
    const hasWebsite = await websiteService.hasWebsite(req.user.companyId);
    if (hasWebsite) {
      return res.status(409).json({
        success: false,
        error: { 
          code: 'WEBSITE_EXISTS', 
          message: 'You already have a website. Please edit your existing website.',
          messageAr: 'لديك موقع بالفعل. يرجى تعديل موقعك الحالي.'
        }
      });
    }

    const settings = await websiteService.createWebsite(req.user.companyId, req.body);

    res.status(201).json({
      success: true,
      message: 'Website created successfully',
      messageAr: 'تم إنشاء الموقع بنجاح',
      data: settings,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/v1/website/settings
 * Update website settings (requires existing website)
 */
router.put('/settings', authenticate, async (req, res, next) => {
  try {
    if (!req.user.companyId) {
      return res.status(400).json({
        success: false,
        error: { code: 'NO_COMPANY', message: 'User has no company' }
      });
    }

    // Check if website exists first
    const hasWebsite = await websiteService.hasWebsite(req.user.companyId);
    if (!hasWebsite) {
      return res.status(404).json({
        success: false,
        error: { 
          code: 'NO_WEBSITE', 
          message: 'No website found. Please create a website first.',
          messageAr: 'لا يوجد موقع. يرجى إنشاء موقع أولاً.'
        }
      });
    }

    const settings = await websiteService.updateSettings(req.user.companyId, req.body);

    res.json({
      success: true,
      message: 'Website settings updated',
      messageAr: 'تم تحديث إعدادات الموقع',
      data: settings,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/website/upload-image
 * Upload image (hero, about, etc.)
 */
router.post('/upload-image', authenticate, upload.single('image'), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        error: { code: 'NO_FILE', message: 'No file uploaded' }
      });
    }

    const type = req.query.type || 'hero';
    const subDir = type === 'about' ? 'about/' : '';
    const imageUrl = `/uploads/website/${subDir}${req.file.filename}`;

    // If it's a hero image, update settings directly
    if (type === 'hero' && req.user.companyId) {
      await websiteService.uploadHeroImage(req.user.companyId, req.file.filename);
    }

    res.json({
      success: true,
      message: 'Image uploaded successfully',
      messageAr: 'تم رفع الصورة بنجاح',
      data: { url: imageUrl, filename: req.file.filename },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/website/slug/check/:slug
 * Check if slug is available
 */
router.get('/slug/check/:slug', authenticate, async (req, res, next) => {
  try {
    const result = await websiteService.checkSlugAvailability(
      req.params.slug.toLowerCase(),
      req.user.companyId
    );

    res.json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/v1/website/slug
 * Update company slug (subdomain)
 */
router.put('/slug', authenticate, async (req, res, next) => {
  try {
    if (!req.user.companyId) {
      return res.status(400).json({
        success: false,
        error: { code: 'NO_COMPANY', message: 'User has no company' }
      });
    }

    const { slug } = req.body;
    
    if (!slug) {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_SLUG', message: 'Slug is required' }
      });
    }

    const company = await websiteService.updateSlug(req.user.companyId, slug.toLowerCase());

    res.json({
      success: true,
      message: 'Subdomain updated successfully',
      messageAr: 'تم تحديث النطاق الفرعي بنجاح',
      data: { slug: company.slug },
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      error: { code: 'SLUG_ERROR', message: error.message }
    });
  }
});

/**
 * POST /api/v1/website/publish
 * Publish/unpublish website
 */
router.post('/publish', authenticate, async (req, res, next) => {
  try {
    if (!req.user.companyId) {
      return res.status(400).json({
        success: false,
        error: { code: 'NO_COMPANY', message: 'User has no company' }
      });
    }

    const { published } = req.body;
    const settings = await websiteService.togglePublish(req.user.companyId, published !== false);

    res.json({
      success: true,
      message: settings.isPublished ? 'Website published' : 'Website unpublished',
      messageAr: settings.isPublished ? 'تم نشر الموقع' : 'تم إلغاء نشر الموقع',
      data: { isPublished: settings.isPublished },
    });
  } catch (error) {
    next(error);
  }
});

// ===========================================
// Category Routes
// ===========================================

/**
 * GET /api/v1/website/categories
 * Get all categories for company
 */
router.get('/categories', authenticate, async (req, res, next) => {
  try {
    if (!req.user.companyId) {
      return res.status(400).json({
        success: false,
        error: { code: 'NO_COMPANY', message: 'User has no company' }
      });
    }

    const categories = await websiteService.getCategories(req.user.companyId);

    res.json({
      success: true,
      data: categories,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/website/categories
 * Create a new category
 */
router.post('/categories', authenticate, async (req, res, next) => {
  try {
    if (!req.user.companyId) {
      return res.status(400).json({
        success: false,
        error: { code: 'NO_COMPANY', message: 'User has no company' }
      });
    }

    const category = await websiteService.createCategory(req.user.companyId, req.body);

    res.status(201).json({
      success: true,
      message: 'Category created',
      messageAr: 'تم إنشاء التصنيف',
      data: category,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/v1/website/categories/:id
 * Update a category
 */
router.put('/categories/:id', authenticate, async (req, res, next) => {
  try {
    if (!req.user.companyId) {
      return res.status(400).json({
        success: false,
        error: { code: 'NO_COMPANY', message: 'User has no company' }
      });
    }

    const category = await websiteService.updateCategory(req.params.id, req.user.companyId, req.body);

    res.json({
      success: true,
      message: 'Category updated',
      messageAr: 'تم تحديث التصنيف',
      data: category,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      error: { code: 'UPDATE_ERROR', message: error.message }
    });
  }
});

/**
 * DELETE /api/v1/website/categories/:id
 * Delete a category
 */
router.delete('/categories/:id', authenticate, async (req, res, next) => {
  try {
    if (!req.user.companyId) {
      return res.status(400).json({
        success: false,
        error: { code: 'NO_COMPANY', message: 'User has no company' }
      });
    }

    await websiteService.deleteCategory(req.params.id, req.user.companyId);

    res.json({
      success: true,
      message: 'Category deleted',
      messageAr: 'تم حذف التصنيف',
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      error: { code: 'DELETE_ERROR', message: error.message }
    });
  }
});

/**
 * PUT /api/v1/website/categories/reorder
 * Reorder categories
 */
router.put('/categories/reorder', authenticate, async (req, res, next) => {
  try {
    if (!req.user.companyId) {
      return res.status(400).json({
        success: false,
        error: { code: 'NO_COMPANY', message: 'User has no company' }
      });
    }

    const { categoryIds } = req.body;
    
    if (!Array.isArray(categoryIds)) {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_DATA', message: 'categoryIds must be an array' }
      });
    }

    const categories = await websiteService.reorderCategories(req.user.companyId, categoryIds);

    res.json({
      success: true,
      message: 'Categories reordered',
      messageAr: 'تم إعادة ترتيب التصنيفات',
      data: categories,
    });
  } catch (error) {
    next(error);
  }
});

// ===========================================
// Public Routes (for website visitors)
// ===========================================

/**
 * GET /api/v1/website/public/:slug/subscription-status
 * Check subscription status for a website
 */
router.get('/public/:slug/subscription-status', async (req, res, next) => {
  try {
    const result = await websiteService.checkSubscriptionStatus(req.params.slug);

    res.json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/website/public/:slug
 * Get public website data by company slug
 */
router.get('/public/:slug', async (req, res, next) => {
  try {
    // First check subscription status
    const subscriptionCheck = await websiteService.checkSubscriptionStatus(req.params.slug);
    
    if (subscriptionCheck.status === 'not_found') {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Website not found' }
      });
    }

    // If subscription expired, return limited data with status
    if (['trial_expired', 'subscription_expired', 'inactive'].includes(subscriptionCheck.status)) {
      return res.json({
        success: true,
        data: {
          subscriptionStatus: subscriptionCheck.status,
          company: {
            name: subscriptionCheck.company?.name,
            logo: subscriptionCheck.company?.logo,
            slug: subscriptionCheck.company?.slug,
          },
          settings: null,
          categories: [],
        },
      });
    }

    const settings = await websiteService.getPublicSettings(req.params.slug);

    // If no website settings but company exists and is active, return empty data instead of 404
    if (!settings) {
      return res.json({
        success: true,
        data: {
          subscriptionStatus: subscriptionCheck.status,
          settings: null,
          categories: [],
        },
      });
    }

    // Get categories
    const categories = await websiteService.getCategories(settings.companyId);

    res.json({
      success: true,
      data: {
        subscriptionStatus: 'active',
        settings,
        categories,
      },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/website/public/:slug/categories
 * Get public categories for a website
 */
router.get('/public/:slug/categories', async (req, res, next) => {
  try {
    const { prisma } = await import('../config/database.js');
    
    const company = await prisma.company.findUnique({
      where: { slug: req.params.slug },
      select: { id: true, isActive: true }
    });

    if (!company || !company.isActive) {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Website not found' }
      });
    }

    const categories = await websiteService.getCategories(company.id);

    res.json({
      success: true,
      data: categories,
    });
  } catch (error) {
    next(error);
  }
});

export default router;




