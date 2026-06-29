/**
 * ===========================================
 * Authentication Routes
 * ===========================================
 */

import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import rateLimit from 'express-rate-limit';
import { authService } from '../services/auth.service.js';
import { authenticate } from '../middleware/auth.js';
import { validate, registerValidation, loginValidation, body } from '../middleware/validate.js';
import { NOVA_DEMO_ACCOUNTS, DEMO_PASSWORD } from '../../prisma/demo-accounts.js';

const NOVA_DEMO_ID_TO_SLUG = {
  burger: 'demo-burger',
  tech: 'demo-tech',
  fashion: 'demo-fashion',
  clinic: 'demo-clinic',
};
import { facebookConversionsService } from '../services/facebook-conversions.service.js';

const router = Router();

// Rate limiting for login endpoint (more restrictive but reasonable)
const loginLimiter = rateLimit({
  windowMs: 5 * 60 * 1000, // 5 minutes (reduced from 15)
  max: 20, // 20 login attempts per 5 minutes per email/IP (increased from 10)
  message: {
    success: false,
    error: {
      code: 'TOO_MANY_LOGIN_ATTEMPTS',
      message: 'Too many login attempts. Please try again in 5 minutes.',
      messageAr: 'تم تجاوز عدد محاولات تسجيل الدخول المسموح بها. يرجى المحاولة مرة أخرى بعد 5 دقائق.',
    },
  },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    // Use email from body if available for better tracking per user
    const email = req.body?.email || req.body?.phone;
    if (email) {
      return `login:${email.toLowerCase().trim()}`;
    }
    // Fallback to IP address
    return req.ip || req.socket?.remoteAddress || req.connection?.remoteAddress || 'unknown';
  },
  skipSuccessfulRequests: true, // Don't count successful logins
  // Reset rate limit store on server restart
  store: undefined, // Use default in-memory store (clears on restart)
});

// Configure multer for avatar uploads
const avatarStorage = multer.diskStorage({
  destination: './uploads/avatars',
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `${uuidv4()}${ext}`);
  },
});

const avatarUpload = multer({
  storage: avatarStorage,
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
 * POST /api/v1/auth/register
 * Register a new user with optional company
 */
router.post('/register', registerValidation, validate, async (req, res, next) => {
  try {
    const { email, password, name, companyName, subdomain, phone, hasWebsite, websiteUrl, facebookPage, instagramAccount, registrationType } = req.body;

    const result = await authService.register({
      email,
      password,
      name,
      companyName,
      subdomain,
      phone,
      hasWebsite,
      websiteUrl,
      facebookPage,
      instagramAccount,
      registrationType,
    });

    // Welcome SMS removed - only send SMS for subscriptions or OTP
    // SMS will be sent when user subscribes or requests OTP

    // Track Facebook Conversions API events for free trial registration
    try {
      const userData = {
        email,
        phone,
        firstName: name?.split(' ')[0],
        lastName: name?.split(' ').slice(1).join(' '),
        ipAddress: req.ip || req.socket?.remoteAddress,
        userAgent: req.get('user-agent'),
      };
      
      // Track Lead event
      await facebookConversionsService.trackLead(userData, {
        content_name: 'Free Trial Registration',
        content_category: 'Registration',
        value: 0,
        eventSourceUrl: req.get('referer') || 'https://workflow.anmka.com/auth/register',
      });
      
      // Track CompleteRegistration event
      await facebookConversionsService.trackCompleteRegistration(userData, {
        content_name: 'Free Trial',
        status: 'completed',
        value: 0,
        eventSourceUrl: req.get('referer') || 'https://workflow.anmka.com/auth/register',
      });
      
      // Track StartTrial custom event
      await facebookConversionsService.trackStartTrial(userData, {
        trial_type: 'free_trial',
        value: 0,
        eventSourceUrl: req.get('referer') || 'https://workflow.anmka.com/auth/register',
      });
    } catch (fbError) {
      console.error('Failed to track Facebook Conversions:', fbError.message);
    }

    // Connect Facebook and Instagram pages if provided (async, don't block registration)
    if (facebookPage && result.user.companyId) {
      // Run in background, don't await
      (async () => {
        try {
          const { facebookService } = await import('../services/facebook.service.js');
          await facebookService.connectPage(
            result.user.companyId,
            facebookPage.accessToken,
            facebookPage.pageId
          );
          logger.info(`Facebook page ${facebookPage.pageId} connected for company ${result.user.companyId}`);
        } catch (fbError) {
          logger.error('Failed to connect Facebook page during registration:', fbError.message);
          // Don't fail registration if Facebook connection fails
        }
      })();
    }

    if (instagramAccount && result.user.companyId && facebookPage) {
      // Run in background, don't await
      (async () => {
        try {
          const { instagramService } = await import('../services/instagram.service.js');
          await instagramService.connectAccount(
            result.user.companyId,
            facebookPage.accessToken, // Use Facebook page access token
            instagramAccount.accountId
          );
          logger.info(`Instagram account ${instagramAccount.accountId} connected for company ${result.user.companyId}`);
        } catch (igError) {
          logger.error('Failed to connect Instagram account during registration:', igError.message);
          // Don't fail registration if Instagram connection fails
        }
      })();
    }

    // Set refresh token cookie
    res.cookie('refreshToken', result.refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
      path: '/',
    });

    res.status(201).json({
      success: true,
      message: 'Registration successful',
      data: {
        user: result.user,
        accessToken: result.accessToken,
        refreshToken: result.refreshToken,
        requiresPhoneVerification: !!phone && !result.user.phoneVerified,
      },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/auth/login
 * Login user with email/mobile + password (no OTP required)
 */
router.post('/login', loginLimiter, [
  body('identifier').notEmpty().withMessage('Email or phone is required'),
  body('password').notEmpty().withMessage('Password is required'),
], validate, async (req, res, next) => {
  try {
    const { identifier, password, email } = req.body;
    
    // Support both 'identifier' and legacy 'email' field
    const loginIdentifier = identifier || email;

    const result = await authService.loginWithIdentifier({
      identifier: loginIdentifier,
      password,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });

    // Set refresh token cookie
    res.cookie('refreshToken', result.refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
      path: '/',
    });

    res.json({
      success: true,
      message: 'Login successful',
      messageAr: 'تم تسجيل الدخول بنجاح',
      data: {
        user: result.user,
        accessToken: result.accessToken,
        refreshToken: result.refreshToken,
      },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/auth/demo-login
 * One-click Nova demo login — credentials stay server-side
 */
router.post('/demo-login', loginLimiter, [
  body('demoId').isIn(Object.keys(NOVA_DEMO_ID_TO_SLUG)).withMessage('Invalid demo account'),
], validate, async (req, res, next) => {
  try {
    const slug = NOVA_DEMO_ID_TO_SLUG[req.body.demoId];
    const demoAccount = NOVA_DEMO_ACCOUNTS.find((a) => a.slug === slug);
    if (!demoAccount) {
      return res.status(404).json({
        success: false,
        error: { message: 'Demo account not found', messageAr: 'الحساب التجريبي غير موجود' },
      });
    }

    const result = await authService.loginWithIdentifier({
      identifier: demoAccount.userEmail,
      password: DEMO_PASSWORD,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });

    res.cookie('refreshToken', result.refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000,
      path: '/',
    });

    res.json({
      success: true,
      message: 'Login successful',
      messageAr: 'تم تسجيل الدخول بنجاح',
      data: {
        user: result.user,
        accessToken: result.accessToken,
        refreshToken: result.refreshToken,
      },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/auth/login-phone
 * Login user with phone number (after OTP verification)
 */
router.post('/login-phone', [
  body('phone').notEmpty().withMessage('Phone number is required'),
], validate, async (req, res, next) => {
  try {
    const { phone } = req.body;

    const result = await authService.loginWithPhone({
      phone,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });

    // Set refresh token cookie
    res.cookie('refreshToken', result.refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
      path: '/',
    });

    res.json({
      success: true,
      message: 'تم تسجيل الدخول بنجاح',
      data: {
        user: result.user,
        accessToken: result.accessToken,
        refreshToken: result.refreshToken,
      },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/auth/refresh
 * Refresh access token
 */
router.post('/refresh', async (req, res, next) => {
  try {
    const refreshToken = req.cookies.refreshToken || req.body.refreshToken;

    if (!refreshToken) {
      return res.status(401).json({
        success: false,
        error: {
          code: 'NO_REFRESH_TOKEN',
          message: 'Refresh token required',
        },
      });
    }

    const result = await authService.refreshToken(refreshToken);

    // Set new refresh token cookie
    res.cookie('refreshToken', result.refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000,
      path: '/',
    });

    res.json({
      success: true,
      data: {
        user: result.user,
        accessToken: result.accessToken,
        refreshToken: result.refreshToken,
      },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/auth/logout
 * Logout user
 */
router.post('/logout', authenticate, async (req, res, next) => {
  try {
    const refreshToken = req.cookies.refreshToken || req.body?.refreshToken;

    await authService.logout(refreshToken, req.user.id);

    // Clear refresh token cookie
    res.clearCookie('refreshToken');

    res.json({
      success: true,
      message: 'Logged out successfully',
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/auth/logout-all
 * Logout from all devices
 */
router.post('/logout-all', authenticate, async (req, res, next) => {
  try {
    await authService.logoutAll(req.user.id);

    res.clearCookie('refreshToken');

    res.json({
      success: true,
      message: 'Logged out from all devices',
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/auth/me
 * Get current user profile
 */
router.get('/me', authenticate, async (req, res, next) => {
  try {
    const user = await authService.getProfile(req.user.id);

    res.json({
      success: true,
      data: user,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/v1/auth/profile
 * Update user profile
 */
router.put('/profile', authenticate, [
  body('name').optional().trim().isLength({ min: 2, max: 100 }),
  body('phone').optional().trim().isLength({ min: 10, max: 20 }),
  body('avatar').optional().trim(),
], validate, async (req, res, next) => {
  try {
    const user = await authService.updateProfile(req.user.id, req.body);

    res.json({
      success: true,
      message: 'Profile updated',
      data: user,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/auth/avatar
 * Upload user avatar
 */
router.post('/avatar', authenticate, avatarUpload.single('avatar'), async (req, res, next) => {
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

    // Construct avatar URL
    const avatarUrl = `/uploads/avatars/${req.file.filename}`;
    
    // Update user profile with avatar URL
    const user = await authService.updateProfile(req.user.id, { avatar: avatarUrl });

    res.json({
      success: true,
      message: 'Avatar uploaded',
      data: { avatar: user.avatar },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/v1/auth/password
 * Change password
 */
router.put('/password', authenticate, [
  body('currentPassword').notEmpty().withMessage('Current password required'),
  body('newPassword')
    .isLength({ min: 8 })
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/),
], validate, async (req, res, next) => {
  try {
    await authService.changePassword(
      req.user.id,
      req.body.currentPassword,
      req.body.newPassword
    );

    res.json({
      success: true,
      message: 'Password changed successfully',
    });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/v1/auth/email
 * Change email
 */
router.put('/email', authenticate, [
  body('newEmail').isEmail().withMessage('Valid email required'),
  body('password').notEmpty().withMessage('Password required'),
], validate, async (req, res, next) => {
  try {
    const updatedUser = await authService.changeEmail(
      req.user.id,
      req.body.newEmail,
      req.body.password
    );

    res.json({
      success: true,
      message: 'Email changed successfully',
      data: updatedUser,
    });
  } catch (error) {
    next(error);
  }
});

// ===========================================
// Forgot Password Routes
// ===========================================

/**
 * POST /api/v1/auth/forgot-password
 * Request password reset OTP via email or SMS
 */
router.post('/forgot-password', [
  body('identifier').notEmpty().withMessage('Email or phone is required'),
], validate, async (req, res, next) => {
  try {
    const { identifier } = req.body;
    
    const result = await authService.requestPasswordReset(identifier);
    
    res.json({
      success: true,
      message: result.channel === 'email' 
        ? 'Password reset code sent to your email'
        : 'Password reset code sent to your phone',
      messageAr: result.channel === 'email'
        ? 'تم إرسال كود التحقق إلى بريدك الإلكتروني'
        : 'تم إرسال كود التحقق إلى رقم هاتفك',
      data: {
        channel: result.channel,
        maskedIdentifier: result.maskedIdentifier
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/auth/verify-reset-otp
 * Verify the OTP code for password reset
 */
router.post('/verify-reset-otp', [
  body('identifier').notEmpty().withMessage('Email or phone is required'),
  body('code').notEmpty().isLength({ min: 4, max: 6 }).withMessage('Valid OTP code is required'),
], validate, async (req, res, next) => {
  try {
    const { identifier, code } = req.body;
    
    const result = await authService.verifyPasswordResetOtp(identifier, code);
    
    res.json({
      success: true,
      message: 'OTP verified successfully',
      messageAr: 'تم التحقق من الكود بنجاح',
      data: {
        resetToken: result.resetToken
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/auth/reset-password
 * Reset password using verified token
 */
router.post('/reset-password', [
  body('resetToken').notEmpty().withMessage('Reset token is required'),
  body('newPassword')
    .isLength({ min: 8 })
    .withMessage('Password must be at least 8 characters')
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
    .withMessage('Password must contain uppercase, lowercase and number'),
], validate, async (req, res, next) => {
  try {
    const { resetToken, newPassword } = req.body;
    
    await authService.resetPassword(resetToken, newPassword);
    
    res.json({
      success: true,
      message: 'Password reset successfully. Please login with your new password.',
      messageAr: 'تم تغيير كلمة المرور بنجاح. يرجى تسجيل الدخول بكلمة المرور الجديدة.'
    });
  } catch (error) {
    next(error);
  }
});

// ===========================================
// Admin Routes (Super Admin only)
// ===========================================

/**
 * GET /api/v1/auth/users
 * List all users (Super Admin only)
 */
router.get('/users', authenticate, async (req, res, next) => {
  try {
    if (req.user.role !== 'SUPER_ADMIN') {
      return res.status(403).json({
        success: false,
        error: { code: 'FORBIDDEN', message: 'Super Admin access required' },
      });
    }

    const users = await authService.listUsers(req.query);

    res.json({
      success: true,
      ...users,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/auth/users/export
 * Export all users to Excel (Super Admin only)
 */
router.get('/users/export', authenticate, async (req, res, next) => {
  try {
    if (req.user.role !== 'SUPER_ADMIN') {
      return res.status(403).json({
        success: false,
        error: { code: 'FORBIDDEN', message: 'Super Admin access required' },
      });
    }

    const { prisma } = await import('../config/database.js');
    const XLSX = await import('xlsx');
    const { businessType } = req.query;

    // Build where clause for company filtering
    let userWhere = {};
    if (businessType === 'ecommerce') {
      userWhere = {
        company: {
          businessType: 'ecommerce'
        }
      };
    } else if (businessType === 'ai') {
      userWhere = {
        company: {
          OR: [
            { businessType: null },
            { businessType: { not: 'ecommerce' } }
          ]
        }
      };
    }

    // Get all users with company data
    const users = await prisma.user.findMany({
      where: userWhere,
      include: {
        company: {
          select: {
            name: true,
            plan: true,
            messageLimit: true,
            phone: true,
            website: true,
            address: true,
            createdAt: true,
            businessType: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    // Calculate messages used for each user
    const usersWithMessages = await Promise.all(
      users.map(async (user) => {
        let messagesUsed = 0;
        if (user.company) {
          messagesUsed = await prisma.message.count({
            where: {
              role: 'ASSISTANT',
              conversation: { companyId: user.company.id },
            },
          });
        }
        return { ...user, messagesUsed };
      })
    );

    // Prepare data for Excel
    const excelData = usersWithMessages.map((user, index) => ({
      '#': index + 1,
      'الاسم / Name': user.name || '',
      'البريد الإلكتروني / Email': user.email || '',
      'الهاتف / Phone': user.phone || '',
      'الدور / Role': user.role === 'SUPER_ADMIN' ? 'مدير عام' : user.role === 'ADMIN' ? 'مدير' : 'مستخدم',
      'اسم الشركة / Company': user.company?.name || '-',
      'الباقة / Plan': user.company?.plan || '-',
      'الرسائل المستخدمة / Messages Used': user.messagesUsed || 0,
      'الحد الأقصى / Message Limit': user.company?.messageLimit || 0,
      'هاتف الشركة / Company Phone': user.company?.phone || '-',
      'الموقع الإلكتروني / Website': user.company?.website || '-',
      'العنوان / Address': user.company?.address || '-',
      'نشط / Active': user.isActive ? 'نعم' : 'لا',
      'تاريخ التسجيل / Registration Date': user.createdAt ? new Date(user.createdAt).toLocaleDateString('ar-EG') : '-',
      'آخر تسجيل دخول / Last Login': user.lastLoginAt ? new Date(user.lastLoginAt).toLocaleDateString('ar-EG') : '-',
    }));

    // Create workbook
    const workbook = XLSX.utils.book_new();
    const worksheet = XLSX.utils.json_to_sheet(excelData);

    // Set column widths
    worksheet['!cols'] = [
      { wch: 5 },   // #
      { wch: 25 },  // Name
      { wch: 30 },  // Email
      { wch: 15 },  // Phone
      { wch: 12 },  // Role
      { wch: 25 },  // Company
      { wch: 12 },  // Plan
      { wch: 15 },  // Messages Used
      { wch: 15 },  // Message Limit
      { wch: 15 },  // Company Phone
      { wch: 30 },  // Website
      { wch: 30 },  // Address
      { wch: 10 },  // Active
      { wch: 18 },  // Registration Date
      { wch: 18 },  // Last Login
    ];

    XLSX.utils.book_append_sheet(workbook, worksheet, 'المستخدمين - Users');

    // Generate buffer
    const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });

    // Set headers for file download
    const filename = `users-export-${new Date().toISOString().split('T')[0]}.xlsx`;
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', buffer.length);

    res.send(buffer);
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/auth/users/:id
 * Get user by ID (Super Admin only)
 */
router.get('/users/:id', authenticate, async (req, res, next) => {
  try {
    if (req.user.role !== 'SUPER_ADMIN') {
      return res.status(403).json({
        success: false,
        error: { code: 'FORBIDDEN', message: 'Super Admin access required' },
      });
    }

    const user = await authService.getUserById(req.params.id);

    res.json({
      success: true,
      data: user,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/v1/auth/users/:id
 * Update user (Super Admin only)
 */
router.put('/users/:id', authenticate, async (req, res, next) => {
  try {
    if (req.user.role !== 'SUPER_ADMIN') {
      return res.status(403).json({
        success: false,
        error: { code: 'FORBIDDEN', message: 'Super Admin access required' },
      });
    }

    const user = await authService.updateUser(req.params.id, req.body);

    res.json({
      success: true,
      message: 'User updated',
      data: user,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /api/v1/auth/users/:id
 * Delete user (Super Admin only)
 */
router.delete('/users/:id', authenticate, async (req, res, next) => {
  try {
    if (req.user.role !== 'SUPER_ADMIN') {
      return res.status(403).json({
        success: false,
        error: { code: 'FORBIDDEN', message: 'Super Admin access required' },
      });
    }

    await authService.deleteUser(req.params.id);

    res.json({
      success: true,
      message: 'User deleted',
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/auth/login-as/:id
 * Login as another user (Super Admin only)
 */
router.post('/login-as/:id', authenticate, async (req, res, next) => {
  try {
    if (req.user.role !== 'SUPER_ADMIN') {
      return res.status(403).json({
        success: false,
        error: { code: 'FORBIDDEN', message: 'Super Admin access required' },
      });
    }

    const result = await authService.loginAsUser(req.params.id, req.user.id);

    // Set refresh token cookie
    res.cookie('refreshToken', result.refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000,
      path: '/',
    });

    res.json({
      success: true,
      message: 'Logged in as user',
      data: {
        user: result.user,
        accessToken: result.accessToken,
        refreshToken: result.refreshToken,
        originalAdminId: req.user.id,
      },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/auth/users/:id/update-subscription
 * Update user's company subscription (Super Admin only)
 */
router.post('/users/:id/update-subscription', authenticate, async (req, res, next) => {
  try {
    if (req.user.role !== 'SUPER_ADMIN') {
      return res.status(403).json({
        success: false,
        error: { code: 'FORBIDDEN', message: 'Super Admin access required' },
      });
    }

    const { prisma } = await import('../config/database.js');
    const { planId, messageLimit, resetMessages, duration } = req.body;

    const user = await prisma.user.findUnique({
      where: { id: req.params.id },
      include: { company: true }
    });

    if (!user || !user.companyId) {
      return res.status(404).json({
        success: false,
        error: { message: 'User or company not found' }
      });
    }

    const updateData = {};

    if (planId) {
      const plan = await prisma.subscriptionPlan.findUnique({
        where: { id: planId }
      });

      if (!plan) {
        return res.status(404).json({
          success: false,
          error: { message: 'Plan not found' }
        });
      }

      // Determine plan type from plan name
      let planType = 'BASIC';
      if (plan.name.toLowerCase().includes('pro')) planType = 'PRO';
      if (plan.name.toLowerCase().includes('enterprise')) planType = 'ENTERPRISE';
      if (plan.name.toLowerCase().includes('starter')) planType = 'STARTER';

      updateData.plan = planType;
      updateData.messageLimit = plan.messageLimit;

      // Calculate subscription dates
      const startDate = new Date();
      const endDate = new Date();
      const durationMonths = duration || (plan.billingCycle === 'YEARLY' ? 12 : 1);
      endDate.setMonth(endDate.getMonth() + durationMonths);

      // Cancel existing active subscriptions
      await prisma.subscription.updateMany({
        where: { companyId: user.companyId, status: 'ACTIVE' },
        data: { status: 'CANCELLED', cancelledAt: new Date() }
      });

      // Create new subscription
      await prisma.subscription.create({
        data: {
          companyId: user.companyId,
          planId: plan.id,
          status: 'ACTIVE',
          startDate,
          endDate,
          amount: plan.price,
          currency: plan.currency || 'EGP'
        }
      });

      updateData.subscriptionStartDate = startDate;
      updateData.subscriptionEndDate = endDate;
    }

    if (messageLimit !== undefined) {
      updateData.messageLimit = parseInt(messageLimit);
    }

    if (resetMessages) {
      updateData.messagesUsed = 0;
    }

    const updatedCompany = await prisma.company.update({
      where: { id: user.companyId },
      data: updateData
    });

    res.json({
      success: true,
      message: 'Subscription updated successfully',
      data: updatedCompany
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/auth/users/send-message
 * Send email or SMS to multiple users (Super Admin only)
 */
router.post('/users/send-message', authenticate, async (req, res, next) => {
  try {
    if (req.user.role !== 'SUPER_ADMIN') {
      return res.status(403).json({
        success: false,
        error: { code: 'FORBIDDEN', message: 'Super Admin access required' },
      });
    }

    const { prisma } = await import('../config/database.js');
    const { logger } = await import('../config/logger.js');
    const { userIds, type, subject, message } = req.body;

    if (!userIds || !Array.isArray(userIds) || userIds.length === 0) {
      return res.status(400).json({
        success: false,
        error: { message: 'User IDs array is required' }
      });
    }

    if (!type || !['email', 'sms', 'both'].includes(type)) {
      return res.status(400).json({
        success: false,
        error: { message: 'Type must be email, sms, or both' }
      });
    }

    if (!message) {
      return res.status(400).json({
        success: false,
        error: { message: 'Message content is required' }
      });
    }

    // Get users
    const users = await prisma.user.findMany({
      where: { id: { in: userIds } },
      select: { id: true, email: true, phone: true, name: true }
    });

    const results = {
      emailsSent: 0,
      smsSent: 0,
      errors: []
    };

    // Send emails
    if (type === 'email' || type === 'both') {
      try {
        const { emailService } = await import('../services/email.service.js');
        for (const user of users) {
          if (user.email) {
            try {
              await emailService.sendEmail({
                to: user.email,
                subject: subject || 'رسالة من أنمكا',
                html: `
                  <div dir="rtl" style="font-family: Arial, sans-serif;">
                    <h2>مرحباً ${user.name}</h2>
                    <div>${message}</div>
                    <hr/>
                    <p style="color: #666; font-size: 12px;">فريق أنمكا</p>
                  </div>
                `
              });
              results.emailsSent++;
            } catch (e) {
              logger.error(`Failed to send email to ${user.email}:`, e.message);
              results.errors.push({ userId: user.id, type: 'email', error: e.message });
            }
          }
        }
      } catch (e) {
        logger.error('Email service error:', e.message);
      }
    }

    // Send SMS
    if (type === 'sms' || type === 'both') {
      try {
        const { smsService } = await import('../services/sms.service.js');
        for (const user of users) {
          if (user.phone) {
            try {
              const smsResult = await smsService.sendSms({
                phone: user.phone,
                message: message,
                language: 'ar',
                type: 'admin_message'
              });
              
              if (smsResult && smsResult.success) {
                results.smsSent++;
                logger.info(`SMS sent successfully to ${user.phone}`);
              } else {
                const errorMsg = smsResult?.message || 'Failed to send SMS';
                logger.error(`Failed to send SMS to ${user.phone}:`, errorMsg);
                results.errors.push({ userId: user.id, type: 'sms', error: errorMsg });
              }
            } catch (e) {
              logger.error(`Failed to send SMS to ${user.phone}:`, e.message);
              results.errors.push({ userId: user.id, type: 'sms', error: e.message });
            }
          }
        }
      } catch (e) {
        logger.error('SMS service error:', e.message);
      }
    }

    // Log the action
    await prisma.activityLog.create({
      data: {
        userId: req.user.id,
        action: 'ADMIN_SEND_MESSAGE',
        entity: 'user',
        details: JSON.stringify({
          type,
          recipientCount: userIds.length,
          emailsSent: results.emailsSent,
          smsSent: results.smsSent
        })
      }
    });

    res.json({
      success: true,
      message: 'Messages sent',
      data: results
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/auth/data-deletion
 * Facebook/Meta Data Deletion Instructions Page
 * Required for Facebook App Review
 */
router.get('/data-deletion', async (req, res) => {
  const htmlContent = `
<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>طلب حذف البيانات - Anmka</title>
    <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body {
            font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
            background: linear-gradient(135deg, #0f172a, #1e3a5f, #0f172a);
            color: #e2e8f0;
            min-height: 100vh;
            padding: 40px 20px;
        }
        .container {
            max-width: 800px;
            margin: 0 auto;
            background: rgba(30, 41, 59, 0.8);
            border: 1px solid rgba(255, 255, 255, 0.1);
            border-radius: 16px;
            padding: 40px;
            backdrop-filter: blur(10px);
        }
        h1 { color: #fff; font-size: 28px; margin-bottom: 24px; }
        h2 { color: #93c5fd; font-size: 20px; margin: 24px 0 12px; }
        p { line-height: 1.8; margin-bottom: 16px; color: #cbd5e1; }
        ul { margin: 16px 0 16px 24px; }
        li { margin-bottom: 8px; line-height: 1.6; }
        a { color: #60a5fa; text-decoration: none; }
        a:hover { text-decoration: underline; }
        .highlight { background: rgba(59, 130, 246, 0.2); padding: 16px; border-radius: 8px; border-right: 4px solid #3b82f6; margin: 20px 0; }
        .email-link { color: #60a5fa; font-weight: bold; }
        .logo { text-align: center; margin-bottom: 24px; }
        .logo img { width: 60px; height: 60px; border-radius: 12px; }
        .footer { text-align: center; margin-top: 32px; padding-top: 24px; border-top: 1px solid rgba(255, 255, 255, 0.1); color: #64748b; font-size: 14px; }
    </style>
</head>
<body>
    <div class="container">
        <div class="logo">
            <img src="https://workflow.anmka.com/logo.png" alt="Anmka">
        </div>
        <h1>طلب حذف بيانات المستخدم</h1>
        <h2>User Data Deletion Request</h2>
        
        <p>نحن نأخذ خصوصيتك على محمل الجد. إذا كنت ترغب في حذف بياناتك من منصة Anmka، يمكنك اتباع الخطوات التالية:</p>
        
        <div class="highlight">
            <h2>كيفية طلب حذف بياناتك</h2>
            <ul>
                <li>أرسل بريدًا إلكترونيًا إلى <a href="mailto:support@anmka.com" class="email-link">support@anmka.com</a></li>
                <li>اذكر في البريد عنوان "طلب حذف البيانات" أو "Data Deletion Request"</li>
                <li>قم بتضمين البريد الإلكتروني المرتبط بحسابك</li>
                <li>سنقوم بمعالجة طلبك خلال 30 يومًا</li>
            </ul>
        </div>
        
        <h2>البيانات التي سيتم حذفها</h2>
        <ul>
            <li>معلومات حسابك (الاسم، البريد الإلكتروني، رقم الهاتف)</li>
            <li>سجل المحادثات المرتبطة بحسابك</li>
            <li>بيانات المنتجات والطلبات</li>
            <li>ملفات تعريف الارتباط والبيانات المخزنة محليًا</li>
        </ul>
        
        <h2>ملاحظات مهمة</h2>
        <ul>
            <li>بعد حذف البيانات، لن تتمكن من استعادة حسابك</li>
            <li>قد نحتفظ ببعض البيانات لأغراض قانونية أو محاسبية</li>
            <li>سيتم إلغاء ربط جميع قنوات التواصل (واتساب، فيسبوك، انستجرام)</li>
        </ul>
        
        <h2>طرق التواصل البديلة</h2>
        <ul>
            <li>البريد الإلكتروني: <a href="mailto:support@anmka.com">support@anmka.com</a></li>
            <li>واتساب: <a href="https://wa.me/201113988835">+20 111 398 8835</a></li>
        </ul>
        
        <div class="footer">
            <p>© 2024 Anmka. جميع الحقوق محفوظة.</p>
            <p style="margin-top: 8px;">
                <a href="https://workflow.anmka.com/privacy-policy">سياسة الخصوصية</a> | 
                <a href="https://workflow.anmka.com/terms-of-service">شروط الخدمة</a>
            </p>
        </div>
    </div>
</body>
</html>
  `;
  
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(htmlContent);
});

/**
 * POST /api/v1/auth/data-deletion-callback
 * Facebook Data Deletion Callback Endpoint
 * This endpoint receives data deletion requests from Facebook
 */
router.post('/data-deletion-callback', async (req, res) => {
  try {
    const { signed_request } = req.body;
    
    // Log the deletion request
    console.log('Received Facebook data deletion request:', {
      timestamp: new Date().toISOString(),
      signedRequest: signed_request ? 'present' : 'missing'
    });
    
    // Generate a confirmation code
    const confirmationCode = `DEL-${Date.now()}-${Math.random().toString(36).substr(2, 9).toUpperCase()}`;
    
    // Return the required response format for Facebook
    res.json({
      url: 'https://workflow.anmka.com/chatbot-api/api/v1/auth/data-deletion',
      confirmation_code: confirmationCode
    });
  } catch (error) {
    console.error('Error processing data deletion callback:', error);
    res.status(500).json({
      url: 'https://workflow.anmka.com/chatbot-api/api/v1/auth/data-deletion',
      confirmation_code: 'ERROR'
    });
  }
});

/**
 * GET /api/v1/auth/admin/plans
 * Get all subscription plans for admin dropdown (Super Admin only)
 */
router.get('/admin/plans', authenticate, async (req, res, next) => {
  try {
    if (req.user.role !== 'SUPER_ADMIN') {
      return res.status(403).json({
        success: false,
        error: { code: 'FORBIDDEN', message: 'Super Admin access required' },
      });
    }

    const { prisma } = await import('../config/database.js');
    
    const plans = await prisma.subscriptionPlan.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: 'asc' }
    });

    res.json({
      success: true,
      data: plans
    });
  } catch (error) {
    next(error);
  }
});

export default router;

