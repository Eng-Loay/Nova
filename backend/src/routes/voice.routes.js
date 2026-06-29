/**
 * ===========================================
 * Voice Routes - Voice Clone Management
 * ===========================================
 */

import { Router } from 'express';
import multer from 'multer';
import { voiceService } from '../services/voice.service.js';
import { authenticate } from '../middleware/auth.js';
import { prisma } from '../config/database.js';
import { logger } from '../config/logger.js';

const router = Router();

// Configure multer for audio uploads
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 25 * 1024 * 1024, // 25MB max
  },
  fileFilter: (req, file, cb) => {
    // Allow audio files only
    if (file.mimetype.startsWith('audio/')) {
      cb(null, true);
    } else {
      cb(new Error('Only audio files are allowed (mp3, wav, etc.)'));
    }
  }
});

/**
 * GET /api/v1/voice
 * Get voice clone for company
 */
router.get('/', authenticate, async (req, res, next) => {
  try {
    const companyId = req.user.companyId;

    if (!companyId) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'MISSING_COMPANY',
          message: 'Company ID is required',
        },
      });
    }

    const voiceClone = await voiceService.getVoiceClone(companyId);

    res.json({
      success: true,
      data: voiceClone,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/voice/upload
 * Upload voice sample for cloning
 */
router.post('/upload', authenticate, upload.single('audio'), async (req, res, next) => {
  try {
    const companyId = req.user.companyId;

    if (!companyId) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'MISSING_COMPANY',
          message: 'Company ID is required',
        },
      });
    }

    if (!req.file) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'NO_FILE',
          message: 'Audio file is required',
        },
      });
    }

    const voiceClone = await voiceService.uploadVoiceSample(
      companyId,
      req.file.buffer,
      req.file.originalname,
      req.file.mimetype
    );

    res.json({
      success: true,
      data: voiceClone,
      message: 'Voice sample uploaded successfully',
    });
  } catch (error) {
    logger.error('Error uploading voice sample:', error);
    next(error);
  }
});

/**
 * POST /api/v1/voice/preview
 * Preview voice clone by generating sample audio
 */
router.post('/preview', authenticate, async (req, res, next) => {
  try {
    const companyId = req.user.companyId;

    if (!companyId) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'MISSING_COMPANY',
          message: 'Company ID is required',
        },
      });
    }

    const preview = await voiceService.previewVoice(companyId);

    res.json({
      success: true,
      data: preview,
    });
  } catch (error) {
    logger.error('Error previewing voice:', error);
    next(error);
  }
});

/**
 * POST /api/v1/voice/activate
 * Activate voice clone for company
 */
router.post('/activate', authenticate, async (req, res, next) => {
  try {
    const companyId = req.user.companyId;
    const { voiceCloneId } = req.body;

    if (!companyId) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'MISSING_COMPANY',
          message: 'Company ID is required',
        },
      });
    }

    if (!voiceCloneId) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'MISSING_VOICE_CLONE_ID',
          message: 'Voice clone ID is required',
        },
      });
    }

    const voiceClone = await voiceService.activateVoiceClone(companyId, voiceCloneId);

    res.json({
      success: true,
      data: voiceClone,
      message: 'Voice clone activated successfully',
    });
  } catch (error) {
    logger.error('Error activating voice clone:', error);
    next(error);
  }
});

/**
 * POST /api/v1/voice/deactivate
 * Deactivate voice clone for company
 */
router.post('/deactivate', authenticate, async (req, res, next) => {
  try {
    const companyId = req.user.companyId;

    if (!companyId) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'MISSING_COMPANY',
          message: 'Company ID is required',
        },
      });
    }

    await voiceService.deactivateVoiceClone(companyId);

    res.json({
      success: true,
      message: 'Voice clone deactivated successfully',
    });
  } catch (error) {
    logger.error('Error deactivating voice clone:', error);
    next(error);
  }
});

/**
 * DELETE /api/v1/voice/:id
 * Delete voice clone
 */
router.delete('/:id', authenticate, async (req, res, next) => {
  try {
    const companyId = req.user.companyId;
    const { id } = req.params;

    if (!companyId) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'MISSING_COMPANY',
          message: 'Company ID is required',
        },
      });
    }

    await voiceService.deleteVoiceClone(companyId, id);

    res.json({
      success: true,
      message: 'Voice clone deleted successfully',
    });
  } catch (error) {
    logger.error('Error deleting voice clone:', error);
    next(error);
  }
});

/**
 * GET /api/v1/voice/generate
 * Generate speech from text (for testing)
 */
router.post('/generate', authenticate, async (req, res, next) => {
  try {
    const companyId = req.user.companyId;
    const { text, voiceModelId } = req.body;

    if (!companyId) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'MISSING_COMPANY',
          message: 'Company ID is required',
        },
      });
    }

    if (!text) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'MISSING_TEXT',
          message: 'Text is required',
        },
      });
    }

    const result = await voiceService.generateSpeech(companyId, text, voiceModelId);

    res.json({
      success: true,
      data: result,
    });
  } catch (error) {
    logger.error('Error generating speech:', error);
    next(error);
  }
});

export default router;


