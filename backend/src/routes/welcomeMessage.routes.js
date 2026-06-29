/**
 * ===========================================
 * Welcome Message Routes
 * ===========================================
 */

import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import { v4 as uuidv4 } from 'uuid';
import fs from 'fs';
import { welcomeMessageService } from '../services/welcomeMessage.service.js';
import { authenticate } from '../middleware/auth.js';
import { validate, body } from '../middleware/validate.js';
import { logger } from '../config/logger.js';

const router = Router();

// Get absolute path to uploads directory
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const uploadsDir = path.join(__dirname, '../../uploads/welcome-messages');

// Ensure uploads/welcome-messages directory exists
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// Configure multer for welcome message image uploads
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
 * GET /api/v1/welcome-message
 * Get welcome message
 */
router.get('/', authenticate, async (req, res, next) => {
  try {
    const welcomeMessage = await welcomeMessageService.get(req.user.companyId);

    res.json({
      success: true,
      data: welcomeMessage,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/welcome-message/upload-image
 * Upload image for welcome message
 */
router.post('/upload-image', authenticate, (req, res, next) => {
  upload.single('image')(req, res, (err) => {
    if (err) {
      logger.error('Welcome message image upload error:', err);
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
      logger.warn('Welcome message image upload: No file received');
      return res.status(400).json({
        success: false,
        error: { 
          message: 'No image file provided',
          messageAr: 'لم يتم تقديم ملف صورة'
        },
      });
    }

    logger.info(`Welcome message image uploaded: ${req.file.filename} to ${req.file.path}`);
    const imageUrl = `/uploads/welcome-messages/${req.file.filename}`;

    res.json({
      success: true,
      data: { imageUrl },
      message: 'Image uploaded successfully',
      messageAr: 'تم رفع الصورة بنجاح'
    });
  });
});

/**
 * PUT /api/v1/welcome-message
 * Create or update welcome message
 */
router.put('/', authenticate, [
  body('message').notEmpty().withMessage('Message is required'),
], validate, async (req, res, next) => {
  try {
    const welcomeMessage = await welcomeMessageService.upsert(
      req.user.companyId,
      req.body,
      req.user.id
    );

    res.json({
      success: true,
      message: 'Welcome message updated',
      messageAr: 'تم تحديث رسالة الترحيب',
      data: welcomeMessage,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/v1/welcome-message/toggle
 * Toggle active status
 */
router.put('/toggle', authenticate, async (req, res, next) => {
  try {
    const welcomeMessage = await welcomeMessageService.toggleActive(
      req.user.companyId,
      req.user.id
    );

    res.json({
      success: true,
      message: `Welcome message ${welcomeMessage.isActive ? 'activated' : 'deactivated'}`,
      messageAr: welcomeMessage.isActive ? 'تم تفعيل رسالة الترحيب' : 'تم إلغاء تفعيل رسالة الترحيب',
      data: welcomeMessage,
    });
  } catch (error) {
    next(error);
  }
});

export default router;


