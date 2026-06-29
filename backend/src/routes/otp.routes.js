/**
 * ===========================================
 * OTP Routes
 * ===========================================
 */

import { Router } from 'express';
import { otpService } from '../services/otp.service.js';
import { prisma } from '../config/database.js';
import { authenticate, optionalAuth } from '../middleware/auth.js';
import { body, validationResult } from 'express-validator';

const router = Router();

/**
 * POST /api/v1/otp/check-phone
 * Check if phone number is already registered
 */
router.post('/check-phone', [
  body('phone').notEmpty().withMessage('Phone number is required'),
  body('context').optional().isIn(['register', 'login']).withMessage('Invalid context')
], async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        error: { message: errors.array()[0].msg }
      });
    }

    const { phone, context = 'register' } = req.body;
    
    // Format phone number
    const formattedPhone = otpService.formatPhoneNumber(phone);
    if (!formattedPhone) {
      return res.status(400).json({
        success: false,
        error: { message: 'Invalid phone number' }
      });
    }
    
    // Check if phone exists
    const existingUser = await prisma.user.findFirst({
      where: { phone: formattedPhone },
      select: { id: true, name: true, email: true }
    });
    
    // Also check without country code
    let existingUserAlt = null;
    if (!existingUser) {
      existingUserAlt = await prisma.user.findFirst({
        where: { phone: phone },
        select: { id: true, name: true, email: true }
      });
    }
    
    const userExists = !!(existingUser || existingUserAlt);
    
    res.json({
      success: true,
      data: {
        exists: userExists,
        canProceed: context === 'login' ? userExists : !userExists,
        message: userExists 
          ? (context === 'register' 
              ? 'هذا الرقم مسجل بالفعل. يمكنك تسجيل الدخول بدلاً من ذلك.' 
              : 'رقم الهاتف موجود. يمكنك المتابعة.')
          : (context === 'login'
              ? 'هذا الرقم غير مسجل. يرجى إنشاء حساب أولاً.'
              : 'رقم الهاتف متاح للتسجيل.')
      }
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      error: { message: error.message }
    });
  }
});

/**
 * POST /api/v1/otp/send
 * Send OTP to phone number
 */
router.post('/send', [
  body('phone').notEmpty().withMessage('Phone number is required'),
  body('type').optional().isIn(['verify', 'login', 'password']).withMessage('Invalid OTP type')
], async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        error: { message: errors.array()[0].msg }
      });
    }

    const { phone, type = 'verify', userId, skipExistsCheck = false } = req.body;
    
    // For registration (verify type), check if phone already exists
    if (type === 'verify' && !skipExistsCheck) {
      const formattedPhone = otpService.formatPhoneNumber(phone);
      const existingUser = await prisma.user.findFirst({
        where: { 
          OR: [
            { phone: formattedPhone },
            { phone: phone }
          ]
        }
      });
      
      if (existingUser) {
        return res.status(409).json({
          success: false,
          error: { 
            code: 'PHONE_EXISTS',
            message: 'هذا الرقم مسجل بالفعل',
            messageEn: 'This phone number is already registered'
          }
        });
      }
    }
    
    // For login type, check if phone exists
    if (type === 'login') {
      const formattedPhone = otpService.formatPhoneNumber(phone);
      const existingUser = await prisma.user.findFirst({
        where: { 
          OR: [
            { phone: formattedPhone },
            { phone: phone }
          ]
        }
      });
      
      if (!existingUser) {
        return res.status(404).json({
          success: false,
          error: { 
            code: 'PHONE_NOT_FOUND',
            message: 'هذا الرقم غير مسجل',
            messageEn: 'This phone number is not registered'
          }
        });
      }
    }
    
    const result = await otpService.sendOtp(phone, type, userId);
    
    res.json({
      success: true,
      message: result.message,
      data: { expiresAt: result.expiresAt }
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      error: { message: error.message }
    });
  }
});

/**
 * POST /api/v1/otp/verify
 * Verify OTP code
 */
router.post('/verify', [
  body('phone').notEmpty().withMessage('Phone number is required'),
  body('code').notEmpty().isLength({ min: 4, max: 10 }).withMessage('Invalid OTP code')
], async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        error: { message: errors.array()[0].msg }
      });
    }

    const { phone, code, type = 'verify' } = req.body;
    
    const result = await otpService.verifyOtp(phone, code, type);
    
    if (!result.success) {
      return res.status(400).json({
        success: false,
        error: { message: result.message }
      });
    }
    
    res.json({
      success: true,
      message: result.message,
      data: { verified: true, userId: result.userId }
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      error: { message: error.message }
    });
  }
});

/**
 * POST /api/v1/otp/resend
 * Resend OTP code
 */
router.post('/resend', [
  body('phone').notEmpty().withMessage('Phone number is required')
], async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        error: { message: errors.array()[0].msg }
      });
    }

    const { phone, type = 'verify', userId } = req.body;
    
    const result = await otpService.resendOtp(phone, type, userId);
    
    res.json({
      success: true,
      message: result.message,
      data: { expiresAt: result.expiresAt }
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      error: { message: error.message }
    });
  }
});

export default router;


