/**
 * ===========================================
 * Knowledge Base Routes
 * ===========================================
 */

import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import { v4 as uuidv4 } from 'uuid';
import fs from 'fs';
import { knowledgeBaseService } from '../services/knowledgeBase.service.js';
import { authenticate, verifyCompanyAccess } from '../middleware/auth.js';
import { validate, knowledgeBaseValidation, idParam, paginationQuery, body } from '../middleware/validate.js';
import { logger } from '../config/logger.js';

const router = Router();

// Get absolute path to uploads directory
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const uploadsDir = path.join(__dirname, '../../uploads/knowledge-base');

// Ensure uploads/knowledge-base directory exists
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// Configure multer for knowledge base image uploads
const storage = multer.diskStorage({
  destination: uploadsDir,
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `${uuidv4()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
  fileFilter: (req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type. Only images are allowed.'), false);
    }
  },
});

/**
 * GET /api/v1/knowledge-base
 * List knowledge base entries
 */
router.get('/', authenticate, paginationQuery, validate, async (req, res, next) => {
  try {
    const result = await knowledgeBaseService.list(req.user.companyId, req.query);

    res.json({
      success: true,
      ...result,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/knowledge-base/categories
 * Get all categories
 */
router.get('/categories', authenticate, async (req, res, next) => {
  try {
    const categories = await knowledgeBaseService.getCategories(req.user.companyId);

    res.json({
      success: true,
      data: categories,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/knowledge-base/export
 * Export all entries
 */
router.get('/export', authenticate, async (req, res, next) => {
  try {
    const entries = await knowledgeBaseService.export(req.user.companyId);

    res.json({
      success: true,
      data: entries,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/knowledge-base
 * Create knowledge base entry (with automatic RAG update)
 */
router.post('/', authenticate, knowledgeBaseValidation, validate, async (req, res, next) => {
  try {
    const entry = await knowledgeBaseService.createWithRAG(
      req.body,
      req.user.companyId,
      req.user.id
    );

    res.status(201).json({
      success: true,
      message: 'Entry created',
      messageAr: 'تم إنشاء المحتوى وسيتم تحديث قاعدة المعرفة الذكية تلقائياً',
      data: entry,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/knowledge-base/upload-image
 * Upload image for knowledge base entry
 */
router.post('/upload-image', authenticate, (req, res, next) => {
  upload.single('image')(req, res, (err) => {
    if (err) {
      logger.error('Knowledge base image upload error:', err);
      // Handle multer errors
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({
          success: false,
          error: { 
            message: 'File too large. Maximum size is 10MB',
            messageAr: 'الملف كبير جداً. الحد الأقصى 10 ميجابايت'
          },
        });
      }
      if (err.message === 'Invalid file type. Only images are allowed.') {
        return res.status(400).json({
          success: false,
          error: { 
            message: 'Invalid file type. Only JPEG, PNG, GIF, and WebP images are allowed',
            messageAr: 'نوع الملف غير صالح. يُسمح فقط بصور JPEG, PNG, GIF, WebP'
          },
        });
      }
      return res.status(400).json({
        success: false,
        error: { message: err.message },
      });
    }

    if (!req.file) {
      logger.warn('Knowledge base image upload: No file received');
      return res.status(400).json({
        success: false,
        error: { 
          message: 'No image file provided',
          messageAr: 'لم يتم تقديم ملف صورة'
        },
      });
    }

    logger.info(`Knowledge base image uploaded: ${req.file.filename} to ${req.file.path}`);
    const imageUrl = `/uploads/knowledge-base/${req.file.filename}`;

    res.json({
      success: true,
      data: { imageUrl },
      message: 'Image uploaded successfully',
      messageAr: 'تم رفع الصورة بنجاح'
    });
  });
});

/**
 * POST /api/v1/knowledge-base/bulk
 * Bulk import entries (with automatic RAG update)
 */
router.post('/bulk', authenticate, [
  body('entries').isArray().withMessage('Entries must be an array'),
  body('entries.*.title').notEmpty().withMessage('Title is required'),
  body('entries.*.content').notEmpty().withMessage('Content is required'),
], validate, async (req, res, next) => {
  try {
    const result = await knowledgeBaseService.bulkImportWithRAG(
      req.user.companyId,
      req.body.entries,
      req.user.id
    );

    res.status(201).json({
      success: true,
      message: `${result.count} entries imported`,
      messageAr: `تم استيراد ${result.count} محتوى وسيتم تحديث قاعدة المعرفة الذكية تلقائياً`,
      data: result,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/knowledge-base/:id
 * Get single entry
 */
router.get('/:id', authenticate, idParam, validate, async (req, res, next) => {
  try {
    const entry = await knowledgeBaseService.getById(req.params.id, req.user.companyId);

    res.json({
      success: true,
      data: entry,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/v1/knowledge-base/:id
 * Update entry (with automatic RAG update)
 */
router.put('/:id', authenticate, idParam, validate, async (req, res, next) => {
  try {
    const entry = await knowledgeBaseService.updateWithRAG(
      req.params.id,
      req.user.companyId,
      req.body,
      req.user.id
    );

    res.json({
      success: true,
      message: 'Entry updated',
      messageAr: 'تم تحديث المحتوى وسيتم تحديث قاعدة المعرفة الذكية تلقائياً',
      data: entry,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/v1/knowledge-base/:id/toggle
 * Toggle active status
 */
router.put('/:id/toggle', authenticate, idParam, validate, async (req, res, next) => {
  try {
    const entry = await knowledgeBaseService.toggleActive(
      req.params.id,
      req.user.companyId,
      req.user.id
    );

    res.json({
      success: true,
      message: `Entry ${entry.isActive ? 'activated' : 'deactivated'}`,
      data: entry,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /api/v1/knowledge-base/:id
 * Delete entry (with automatic RAG update)
 */
router.delete('/:id', authenticate, idParam, validate, async (req, res, next) => {
  try {
    await knowledgeBaseService.deleteWithRAG(req.params.id, req.user.companyId, req.user.id);

    res.json({
      success: true,
      message: 'Entry deleted',
      messageAr: 'تم حذف المحتوى وسيتم تحديث قاعدة المعرفة الذكية تلقائياً',
    });
  } catch (error) {
    next(error);
  }
});

export default router;



