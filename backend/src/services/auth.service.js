/**
 * ===========================================
 * Authentication Service
 * ===========================================
 */

import bcrypt from 'bcryptjs';
import { prisma, executeWithRetry } from '../config/database.js';
import { logger } from '../config/logger.js';
import { AppError } from '../middleware/errorHandler.js';
import { generateTokenPair, revokeRefreshToken, revokeAllUserTokens, verifyRefreshToken } from '../utils/jwt.js';
import { generateSlug, sanitizeUser, cleanSubdomain, validateSubdomain } from '../utils/helpers.js';
import { ROLES } from '../config/constants.js';
import { leadsService } from './leads.service.js';

class AuthService {
  /**
   * Register a new user with optional company
   */
  async register({ email, password, name, companyName, subdomain, phone, hasWebsite, websiteUrl, phoneVerified = false, facebookPage, instagramAccount, registrationType }) {
    // Phone is required
    if (!phone) {
      throw new AppError('Phone number is required', 400, 'PHONE_REQUIRED');
    }

    // Generate email from phone if not provided
    let userEmail = email;
    if (!userEmail) {
      // Format phone: remove non-digits, ensure it starts with country code
      let formattedPhone = phone.replace(/\D/g, '');
      if (formattedPhone.startsWith('0')) {
        formattedPhone = '20' + formattedPhone.substring(1);
      } else if (!formattedPhone.startsWith('20') && formattedPhone.length === 10) {
        formattedPhone = '20' + formattedPhone;
      }
      userEmail = `user_${formattedPhone}@anmka.phone`;
    }

    // Check if email already exists (only if provided)
    if (email) {
      const existingUser = await executeWithRetry(async () => {
        return await prisma.user.findUnique({
          where: { email: userEmail },
        });
      });

      if (existingUser) {
        throw new AppError('Email already registered', 409, 'EMAIL_EXISTS');
      }
    }

    // Check if phone number already exists
    const existingPhone = await executeWithRetry(async () => {
      return await prisma.user.findFirst({
        where: { phone: phone },
      });
    });

    if (existingPhone) {
      throw new AppError('Phone number already registered', 409, 'PHONE_EXISTS');
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 12);

    // Calculate trial end date (2 days from now)
    const trialStartDate = new Date();
    const trialEndDate = new Date();
    trialEndDate.setDate(trialEndDate.getDate() + 2);

    // Default company name when not provided (registration without company name field)
    const displayCompanyName = (companyName && String(companyName).trim()) || (name && name.trim() ? `${name.trim()} - متجر` : `متجر ${phone.replace(/\D/g, '').slice(-6)}`);

    // Create user with transaction — always create a company so user has trial and shows "تجريبي"
    const result = await prisma.$transaction(async (tx) => {
      let company = null;

      // Always create company (with provided or default name) so subscription status is TRIAL
      let slug;
      if (subdomain && (companyName || name)) {
        const cleaned = cleanSubdomain(subdomain);
        if (cleaned) {
          const validation = validateSubdomain(cleaned);
          if (validation.valid) {
            const existing = await tx.company.findUnique({ where: { slug: cleaned } });
            if (!existing) slug = cleaned;
          }
        }
      }
      if (!slug) {
        slug = generateSlug(displayCompanyName);
        let counter = 1;
        let uniqueSlug = slug;
        while (await tx.company.findUnique({ where: { slug: uniqueSlug } })) {
          uniqueSlug = `${slug}-${counter}`;
          counter++;
        }
        slug = uniqueSlug;
      }

      company = await tx.company.create({
        data: {
          name: displayCompanyName,
          slug: slug,
          phone: phone,
          website: hasWebsite ? websiteUrl : null,
          plan: 'TRIAL',
          trialStartDate,
          trialEndDate,
          messageLimit: 100, // Free trial limit
          messagesUsed: 0,
          businessType: registrationType === 'store' ? 'ecommerce' : null,
        },
      });

      // Create welcome notification
      await tx.notification.create({
        data: {
          companyId: company.id,
          type: 'TRIAL_STARTED',
          title: 'Welcome to Anmka!',
          titleAr: 'مرحباً بك في أنمكا!',
          message: 'Your 2-day free trial has started. You have 100 messages to test our AI chatbot.',
          messageAr: 'بدأت تجربتك المجانية لمدة يومين. لديك 100 رسالة لتجربة روبوت الدردشة الذكي.',
          actionUrl: '/dashboard/overview',
          actionText: 'Get Started',
          actionTextAr: 'ابدأ الآن'
        }
      });

      // Create user
      const user = await tx.user.create({
        data: {
          email: userEmail,
          password: hashedPassword,
          name,
          phone,
          phoneVerified: phoneVerified,
          role: company ? ROLES.ADMIN : ROLES.USER,
          companyId: company?.id,
        },
        include: {
          company: true,
        },
      });

      // Log activity
      await tx.activityLog.create({
        data: {
          userId: user.id,
          companyId: company?.id,
          action: 'USER_REGISTERED',
          entity: 'user',
          entityId: user.id,
          details: JSON.stringify({ email, companyName, phone, hasWebsite }),
        },
      });

      return user;
    });

    // Generate tokens
    const tokens = await generateTokenPair(result.id);

    logger.info(`User registered: ${email}`);

    // Send welcome email (in background) - only if real email provided
    if (email && !userEmail.includes('@anmka.phone')) {
      try {
        const { emailService } = await import('./email.service.js');
        await emailService.sendWelcomeEmail(userEmail, name);
        logger.info(`Welcome email sent to: ${userEmail}`);
      } catch (emailError) {
        logger.error('Failed to send welcome email:', emailError.message);
      }
    }
    // Add trial user as lead for admin (instant on signup)
    try {
      await leadsService.addLead({
        userId: result.id,
        companyId: result.companyId,
        name,
        email: userEmail,
        phone,
        companyName: result.company?.name,
        source: 'signup'
      });
    } catch (leadError) {
      logger.error('Failed to add lead:', leadError.message);
    }

    return {
      user: sanitizeUser(result),
      ...tokens,
    };
  }

  /**
   * Login user
   */
  async login({ email, password, ipAddress, userAgent }) {
    // Normalize email: trim and convert to lowercase
    const normalizedEmail = email?.trim().toLowerCase();
    
    logger.info(`Login attempt for email: ${normalizedEmail} from IP: ${ipAddress}`);
    
    // Find user
    const user = await executeWithRetry(async () => {
      return await prisma.user.findUnique({
        where: { email: normalizedEmail },
        include: { company: true },
      });
    });

    if (!user) {
      logger.warn(`Login attempt failed: User not found for email: ${normalizedEmail} from IP: ${ipAddress}`);
      throw new AppError('Invalid credentials', 401, 'INVALID_CREDENTIALS');
    }

    // Check if account is active
    if (!user.isActive) {
      logger.warn(`Login attempt failed: Account deactivated for email: ${email} from IP: ${ipAddress}`);
      throw new AppError('Account is deactivated', 403, 'ACCOUNT_DEACTIVATED');
    }

    // Verify password
    const isValidPassword = await bcrypt.compare(password, user.password);

    if (!isValidPassword) {
      logger.warn(`Login attempt failed: Invalid password for email: ${email} from IP: ${ipAddress}`);
      throw new AppError('Invalid credentials', 401, 'INVALID_CREDENTIALS');
    }

    // Update last login
    await executeWithRetry(async () => {
      return await prisma.user.update({
        where: { id: user.id },
        data: { lastLoginAt: new Date() },
      });
    });

    // Log activity
    await executeWithRetry(async () => {
      return await prisma.activityLog.create({
        data: {
          userId: user.id,
          companyId: user.companyId,
          action: 'USER_LOGIN',
          entity: 'user',
          entityId: user.id,
          ipAddress,
          userAgent,
        },
      });
    });

    // Generate tokens
    const tokens = await generateTokenPair(user.id);

    logger.info(`User logged in: ${email}`);

    return {
      user: sanitizeUser(user),
      ...tokens,
    };
  }

  /**
   * Login user with email or phone + password (no OTP)
   */
  async loginWithIdentifier({ identifier, password, ipAddress, userAgent }) {
    // Normalize identifier
    const normalizedIdentifier = identifier?.trim().toLowerCase();
    
    logger.info(`Login attempt for identifier: ${normalizedIdentifier} from IP: ${ipAddress}`);
    
    // Determine if identifier is email or phone
    const isEmail = normalizedIdentifier.includes('@');
    
    let user = null;
    
    if (isEmail) {
      // Find by email
      user = await executeWithRetry(async () => {
        return await prisma.user.findUnique({
          where: { email: normalizedIdentifier },
          include: { company: true },
        });
      });
    } else {
      // Find by phone - format phone number
      let formattedPhone = normalizedIdentifier.replace(/\D/g, '');
      if (formattedPhone.startsWith('0')) {
        formattedPhone = '20' + formattedPhone.substring(1);
      } else if (!formattedPhone.startsWith('20') && formattedPhone.length === 10) {
        formattedPhone = '20' + formattedPhone;
      }
      
      // Try formatted phone
      user = await executeWithRetry(async () => {
        return await prisma.user.findFirst({
          where: { phone: formattedPhone },
          include: { company: true },
        });
      });
      
      // Try original phone format
      if (!user) {
        user = await executeWithRetry(async () => {
          return await prisma.user.findFirst({
            where: { phone: normalizedIdentifier },
            include: { company: true },
          });
        });
      }
    }

    if (!user) {
      logger.warn(`Login attempt failed: User not found for identifier: ${normalizedIdentifier} from IP: ${ipAddress}`);
      throw new AppError('بيانات الدخول غير صحيحة', 401, 'INVALID_CREDENTIALS');
    }

    // Check if account is active
    if (!user.isActive) {
      logger.warn(`Login attempt failed: Account deactivated for identifier: ${normalizedIdentifier} from IP: ${ipAddress}`);
      throw new AppError('الحساب معطل', 403, 'ACCOUNT_DEACTIVATED');
    }

    // Verify password
    const isValidPassword = await bcrypt.compare(password, user.password);

    if (!isValidPassword) {
      logger.warn(`Login attempt failed: Invalid password for identifier: ${normalizedIdentifier} from IP: ${ipAddress}`);
      throw new AppError('بيانات الدخول غير صحيحة', 401, 'INVALID_CREDENTIALS');
    }

    // Update last login
    await executeWithRetry(async () => {
      return await prisma.user.update({
        where: { id: user.id },
        data: { lastLoginAt: new Date() },
      });
    });

    // Log activity
    await executeWithRetry(async () => {
      return await prisma.activityLog.create({
        data: {
          userId: user.id,
          companyId: user.companyId,
          action: 'USER_LOGIN',
          entity: 'user',
          entityId: user.id,
          ipAddress,
          userAgent,
          details: JSON.stringify({ loginMethod: isEmail ? 'email' : 'phone' })
        },
      });
    });

    // Generate tokens
    const tokens = await generateTokenPair(user.id);

    logger.info(`User logged in: ${normalizedIdentifier}`);

    return {
      user: sanitizeUser(user),
      ...tokens,
    };
  }

  /**
   * Login user with phone number and OTP (legacy - keeping for backwards compatibility)
   */
  async loginWithPhone({ phone, ipAddress, userAgent }) {
    // Format phone number
    let formattedPhone = phone.toString().replace(/\D/g, '');
    if (formattedPhone.startsWith('0')) {
      formattedPhone = '20' + formattedPhone.substring(1);
    } else if (!formattedPhone.startsWith('20') && formattedPhone.length === 10) {
      formattedPhone = '20' + formattedPhone;
    }

    // Find user by phone
    let user = await executeWithRetry(async () => {
      return await prisma.user.findFirst({
        where: { phone: formattedPhone },
        include: { company: true },
      });
    });

    // Try with original phone format
    if (!user) {
      user = await executeWithRetry(async () => {
        return await prisma.user.findFirst({
          where: { phone: phone },
          include: { company: true },
        });
      });
    }

    if (!user) {
      throw new AppError('رقم الهاتف غير مسجل', 404, 'PHONE_NOT_FOUND');
    }

    // Check if account is active
    if (!user.isActive) {
      throw new AppError('الحساب معطل', 403, 'ACCOUNT_DEACTIVATED');
    }

    // Update last login and phone verified status
    await executeWithRetry(async () => {
      return await prisma.user.update({
        where: { id: user.id },
        data: { 
          lastLoginAt: new Date(),
          phoneVerified: true
        },
      });
    });

    // Log activity
    await executeWithRetry(async () => {
      return await prisma.activityLog.create({
        data: {
          userId: user.id,
          companyId: user.companyId,
          action: 'USER_LOGIN_PHONE',
          entity: 'user',
          entityId: user.id,
          ipAddress,
          userAgent,
          details: JSON.stringify({ loginMethod: 'phone_otp' })
        },
      });
    });

    // Generate tokens
    const tokens = await generateTokenPair(user.id);

    logger.info(`User logged in with phone: ${phone}`);

    return {
      user: sanitizeUser(user),
      ...tokens,
    };
  }

  /**
   * Refresh access token
   */
  async refreshToken(token) {
    const refreshTokenRecord = await verifyRefreshToken(token);

    if (!refreshTokenRecord) {
      throw new AppError('Invalid or expired refresh token', 401, 'INVALID_TOKEN');
    }

    const user = refreshTokenRecord.user;

    if (!user.isActive) {
      throw new AppError('Account is deactivated', 403, 'ACCOUNT_DEACTIVATED');
    }

    // Revoke old refresh token
    await revokeRefreshToken(token);

    // Generate new token pair
    const tokens = await generateTokenPair(user.id);

    return {
      user: sanitizeUser(user),
      ...tokens,
    };
  }

  /**
   * Logout user
   */
  async logout(refreshToken, userId) {
    if (refreshToken) {
      await revokeRefreshToken(refreshToken);
    }

    // Log activity
    if (userId) {
      await executeWithRetry(async () => {
        return await prisma.activityLog.create({
          data: {
            userId,
            action: 'USER_LOGOUT',
            entity: 'user',
            entityId: userId,
          },
        });
      });
    }

    logger.info(`User logged out: ${userId}`);
  }

  /**
   * Logout from all devices
   */
  async logoutAll(userId) {
    await revokeAllUserTokens(userId);

    await executeWithRetry(async () => {
      return await prisma.activityLog.create({
        data: {
          userId,
          action: 'USER_LOGOUT_ALL',
          entity: 'user',
          entityId: userId,
        },
      });
    });

    logger.info(`User logged out from all devices: ${userId}`);
  }

  /**
   * Change password
   */
  async changePassword(userId, currentPassword, newPassword) {
    const user = await executeWithRetry(async () => {
      return await prisma.user.findUnique({
        where: { id: userId },
      });
    });

    if (!user) {
      throw new AppError('User not found', 404, 'NOT_FOUND');
    }

    // Verify current password
    const isValid = await bcrypt.compare(currentPassword, user.password);

    if (!isValid) {
      throw new AppError('Current password is incorrect', 400, 'INVALID_PASSWORD');
    }

    // Hash new password
    const hashedPassword = await bcrypt.hash(newPassword, 12);

    // Update password
    await executeWithRetry(async () => {
      return await prisma.user.update({
        where: { id: userId },
        data: { password: hashedPassword },
      });
    });

    // Revoke all refresh tokens
    await revokeAllUserTokens(userId);

    // Log activity
    await executeWithRetry(async () => {
      return await prisma.activityLog.create({
        data: {
          userId,
          action: 'PASSWORD_CHANGED',
          entity: 'user',
          entityId: userId,
        },
      });
    });

    logger.info(`Password changed for user: ${userId}`);
  }

  /**
   * Change email
   */
  async changeEmail(userId, newEmail, password) {
    const user = await executeWithRetry(async () => {
      return await prisma.user.findUnique({
        where: { id: userId },
      });
    });

    if (!user) {
      throw new AppError('User not found', 404, 'NOT_FOUND');
    }

    // Verify password
    const isValid = await bcrypt.compare(password, user.password);

    if (!isValid) {
      throw new AppError('Password is incorrect', 400, 'INVALID_PASSWORD');
    }

    // Check if email already exists
    const existingUser = await executeWithRetry(async () => {
      return await prisma.user.findUnique({
        where: { email: newEmail },
      });
    });

    if (existingUser && existingUser.id !== userId) {
      throw new AppError('Email already registered', 409, 'EMAIL_EXISTS');
    }

    // Update email
    const updatedUser = await executeWithRetry(async () => {
      return await prisma.user.update({
        where: { id: userId },
        data: { email: newEmail },
        include: { company: true },
      });
    });

    // Log activity
    await executeWithRetry(async () => {
      return await prisma.activityLog.create({
        data: {
          userId,
          action: 'EMAIL_CHANGED',
          entity: 'user',
          entityId: userId,
          details: JSON.stringify({ oldEmail: user.email, newEmail }),
        },
      });
    });

    logger.info(`Email changed for user: ${userId} from ${user.email} to ${newEmail}`);

    return sanitizeUser(updatedUser);
  }

  /**
   * Get current user profile
   */
  async getProfile(userId) {
    const user = await executeWithRetry(async () => {
      return await prisma.user.findUnique({
        where: { id: userId },
        include: { company: true },
      });
    });

    if (!user) {
      throw new AppError('User not found', 404, 'NOT_FOUND');
    }

    return sanitizeUser(user);
  }

  /**
   * Update user profile
   */
  async updateProfile(userId, data) {
    const { name, avatar, phone } = data;

    // Check if phone number already exists (if being updated)
    if (phone && phone.trim() !== '') {
      const existingUser = await executeWithRetry(async () => {
        return await prisma.user.findFirst({
          where: {
            phone: phone.trim(),
            id: { not: userId },
          },
        });
      });

      if (existingUser) {
        throw new AppError('Phone number already registered', 409, 'PHONE_EXISTS');
      }
    }

    const user = await executeWithRetry(async () => {
      return await prisma.user.update({
        where: { id: userId },
        data: {
          ...(name && { name }),
          ...(avatar !== undefined && { avatar: avatar || null }),
          ...(phone !== undefined && { phone: phone ? phone.trim() : null }),
        },
        include: { company: true },
      });
    });

    return sanitizeUser(user);
  }

  /**
   * Request password reset - send OTP via email or SMS
   */
  async requestPasswordReset(identifier) {
    const normalizedIdentifier = identifier?.trim().toLowerCase();
    const isEmail = normalizedIdentifier.includes('@');
    
    let user = null;
    
    if (isEmail) {
      user = await executeWithRetry(async () => {
        return await prisma.user.findUnique({
          where: { email: normalizedIdentifier },
        });
      });
    } else {
      // Format phone number
      let formattedPhone = normalizedIdentifier.replace(/\D/g, '');
      if (formattedPhone.startsWith('0')) {
        formattedPhone = '20' + formattedPhone.substring(1);
      } else if (!formattedPhone.startsWith('20') && formattedPhone.length === 10) {
        formattedPhone = '20' + formattedPhone;
      }
      
      user = await executeWithRetry(async () => {
        return await prisma.user.findFirst({
          where: { phone: formattedPhone },
        });
      });
      
      if (!user) {
        user = await executeWithRetry(async () => {
          return await prisma.user.findFirst({
            where: { phone: normalizedIdentifier },
          });
        });
      }
    }

    if (!user) {
      throw new AppError('الحساب غير موجود', 404, 'USER_NOT_FOUND');
    }

    // Generate OTP
    const otpCode = Math.floor(100000 + Math.random() * 900000).toString();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

    // Delete any existing OTP for this user
    await prisma.otpCode.deleteMany({
      where: {
        userId: user.id,
        type: 'PASSWORD_RESET'
      }
    });

    // Create new OTP
    await prisma.otpCode.create({
      data: {
        userId: user.id,
        phone: user.phone || user.email,
        code: otpCode,
        type: 'PASSWORD_RESET',
        expiresAt
      }
    });

    // Send OTP
    let maskedIdentifier = '';
    
    if (isEmail && user.email) {
      // Send via email
      try {
        const { emailService } = await import('./email.service.js');
        await emailService.sendEmail({
          to: user.email,
          subject: 'إعادة تعيين كلمة المرور - أنمكا',
          html: `
            <div dir="rtl" style="font-family: Arial, sans-serif; max-width: 500px; margin: 0 auto; padding: 20px; background: linear-gradient(135deg, #1e3a5f 0%, #0f172a 100%); border-radius: 16px;">
              <div style="text-align: center; margin-bottom: 24px;">
                <h1 style="color: #3b82f6; margin: 0;">أنمكا</h1>
              </div>
              <div style="background: rgba(255,255,255,0.1); border-radius: 12px; padding: 24px;">
                <h2 style="color: #fff; margin-top: 0;">إعادة تعيين كلمة المرور</h2>
                <p style="color: #94a3b8;">استخدم الكود التالي لإعادة تعيين كلمة المرور:</p>
                <div style="background: #3b82f6; color: #fff; font-size: 32px; font-weight: bold; text-align: center; padding: 16px; border-radius: 8px; letter-spacing: 8px; margin: 24px 0;">
                  ${otpCode}
                </div>
                <p style="color: #94a3b8; font-size: 14px;">هذا الكود صالح لمدة 10 دقائق فقط.</p>
                <p style="color: #ef4444; font-size: 14px;">إذا لم تطلب هذا الكود، يرجى تجاهل هذا البريد.</p>
              </div>
            </div>
          `
        });
        maskedIdentifier = user.email.replace(/(.{2})(.*)(@.*)/, '$1***$3');
      } catch (e) {
        logger.error('Failed to send password reset email:', e.message);
        throw new AppError('فشل في إرسال كود التحقق', 500, 'EMAIL_SEND_FAILED');
      }
      
      return { channel: 'email', maskedIdentifier };
    } else if (user.phone) {
      // Send via SMS
      try {
        const { smsService } = await import('./sms.service.js');
        await smsService.sendSms({
          phone: user.phone,
          message: `كود إعادة تعيين كلمة المرور: ${otpCode}\nصالح لمدة 10 دقائق.\nأنمكا`,
          language: 'ar',
          type: 'password_reset'
        });
        maskedIdentifier = user.phone.replace(/(.{4})(.*)(.{2})/, '$1****$3');
      } catch (e) {
        logger.error('Failed to send password reset SMS:', e.message);
        throw new AppError('فشل في إرسال كود التحقق', 500, 'SMS_SEND_FAILED');
      }
      
      return { channel: 'sms', maskedIdentifier };
    }

    throw new AppError('لا يوجد بريد إلكتروني أو رقم هاتف مسجل', 400, 'NO_CONTACT_INFO');
  }

  /**
   * Verify password reset OTP
   */
  async verifyPasswordResetOtp(identifier, code) {
    const normalizedIdentifier = identifier?.trim().toLowerCase();
    const isEmail = normalizedIdentifier.includes('@');
    
    let user = null;
    
    if (isEmail) {
      user = await prisma.user.findUnique({
        where: { email: normalizedIdentifier },
      });
    } else {
      let formattedPhone = normalizedIdentifier.replace(/\D/g, '');
      if (formattedPhone.startsWith('0')) {
        formattedPhone = '20' + formattedPhone.substring(1);
      } else if (!formattedPhone.startsWith('20') && formattedPhone.length === 10) {
        formattedPhone = '20' + formattedPhone;
      }
      
      user = await prisma.user.findFirst({
        where: { phone: formattedPhone },
      });
      
      if (!user) {
        user = await prisma.user.findFirst({
          where: { phone: normalizedIdentifier },
        });
      }
    }

    if (!user) {
      throw new AppError('الحساب غير موجود', 404, 'USER_NOT_FOUND');
    }

    // Find valid OTP
    const otpRecord = await prisma.otpCode.findFirst({
      where: {
        userId: user.id,
        code: code,
        type: 'PASSWORD_RESET',
        isUsed: false,
        expiresAt: { gt: new Date() }
      }
    });

    if (!otpRecord) {
      throw new AppError('كود التحقق غير صحيح أو منتهي الصلاحية', 400, 'INVALID_OTP');
    }

    // Mark OTP as used
    await prisma.otpCode.update({
      where: { id: otpRecord.id },
      data: { isUsed: true }
    });

    // Generate reset token (valid for 15 minutes)
    const { v4: uuidv4 } = await import('uuid');
    const resetToken = uuidv4();
    
    // Store reset token in OTP record
    await prisma.otpCode.create({
      data: {
        userId: user.id,
        phone: user.phone || user.email,
        code: resetToken,
        type: 'PASSWORD_RESET',
        expiresAt: new Date(Date.now() + 15 * 60 * 1000)
      }
    });

    return { resetToken };
  }

  /**
   * Reset password using verified token
   */
  async resetPassword(resetToken, newPassword) {
    // Find valid reset token
    const tokenRecord = await prisma.otpCode.findFirst({
      where: {
        code: resetToken,
        type: 'PASSWORD_RESET',
        isUsed: false,
        expiresAt: { gt: new Date() }
      },
      include: { user: true }
    });

    if (!tokenRecord || !tokenRecord.user) {
      throw new AppError('رمز إعادة التعيين غير صحيح أو منتهي الصلاحية', 400, 'INVALID_RESET_TOKEN');
    }

    // Hash new password
    const hashedPassword = await bcrypt.hash(newPassword, 12);

    // Update password
    await prisma.user.update({
      where: { id: tokenRecord.userId },
      data: { password: hashedPassword }
    });

    // Mark token as used
    await prisma.otpCode.update({
      where: { id: tokenRecord.id },
      data: { isUsed: true }
    });

    // Revoke all refresh tokens
    await revokeAllUserTokens(tokenRecord.userId);

    // Log activity
    await prisma.activityLog.create({
      data: {
        userId: tokenRecord.userId,
        action: 'PASSWORD_RESET',
        entity: 'user',
        entityId: tokenRecord.userId,
      },
    });

    logger.info(`Password reset for user: ${tokenRecord.userId}`);
  }

  /**
   * Create super admin (first run)
   */
  async createSuperAdmin() {
    const email = process.env.ADMIN_EMAIL || 'admin@example.com';
    const password = process.env.ADMIN_PASSWORD || 'Admin@123456';

    // Check if super admin exists
    const existingAdmin = await prisma.user.findFirst({
      where: { role: ROLES.SUPER_ADMIN },
    });

    if (existingAdmin) {
      logger.info('Super admin already exists');
      return null;
    }

    // Create super admin
    const hashedPassword = await bcrypt.hash(password, 12);

    const admin = await prisma.user.create({
      data: {
        email,
        password: hashedPassword,
        name: 'Super Admin',
        role: ROLES.SUPER_ADMIN,
        isActive: true,
      },
    });

    logger.info(`Super admin created: ${email}`);

    return sanitizeUser(admin);
  }

  // ===========================================
  // Admin Methods (Super Admin only)
  // ===========================================

  /**
   * List all users with comprehensive filtering
   */
  async listUsers(query = {}) {
    const { 
      page = 1, 
      limit = 20, 
      search, 
      role, 
      companyId, 
      isActive,
      hasWebsite,
      subscriptionStatus: filterSubscriptionStatus,
      plan,
      businessType
    } = query;
    const skip = (page - 1) * limit;

    const where = {};

    if (search) {
      where.OR = [
        { name: { contains: search } },
        { email: { contains: search } },
        { phone: { contains: search } },
      ];
    }

    if (role) {
      where.role = role;
    }

    if (companyId) {
      where.companyId = companyId;
    }

    if (isActive !== undefined) {
      where.isActive = isActive === 'true' || isActive === true;
    }

    // Build company filter by merging all conditions
    const companyConditions = [];
    
    // Filter by plan
    if (plan) {
      companyConditions.push({ plan });
    }

    // Filter by business type (AI vs Store)
    if (businessType) {
      if (businessType === 'ai') {
        // AI users: businessType is null or not 'ecommerce'
        companyConditions.push({
          OR: [
            { businessType: null },
            { businessType: { not: 'ecommerce' } }
          ]
        });
      } else if (businessType === 'ecommerce') {
        // Store users: businessType is 'ecommerce'
        companyConditions.push({ businessType: 'ecommerce' });
      }
    }

    // Filter by has website
    if (hasWebsite !== undefined) {
      if (hasWebsite === 'true' || hasWebsite === true) {
        companyConditions.push({ website: { not: null } });
      } else {
        companyConditions.push({
          OR: [{ website: null }, { website: '' }]
        });
      }
    }

    // Combine all company conditions with AND
    if (companyConditions.length > 0) {
      if (companyConditions.length === 1) {
        where.company = companyConditions[0];
      } else {
        where.company = { AND: companyConditions };
      }
    }

    const [users, total] = await prisma.$transaction([
      prisma.user.findMany({
        where,
        skip,
        take: parseInt(limit),
        orderBy: { createdAt: 'desc' },
        include: {
          company: {
            select: {
              id: true,
              name: true,
              slug: true,
              plan: true,
              website: true,
              trialEndDate: true,
              subscriptionEndDate: true,
              messagesUsed: true,
              messageLimit: true,
            },
          },
        },
      }),
      prisma.user.count({ where }),
    ]);

    // USD to EGP rate
    const USD_TO_EGP = 49.45;

    // Enrich users with subscription status and token costs
    const enrichedUsers = await Promise.all(users.map(async (user) => {
      const sanitized = sanitizeUser(user);
      
      // Add phone to sanitized user
      sanitized.phone = user.phone;
      
      // Calculate subscription status
      let subscriptionStatus = 'inactive';
      let activeSubscription = null;
      
      if (user.company) {
        const now = new Date();
        activeSubscription = await prisma.subscription.findFirst({
          where: {
            companyId: user.company.id,
            status: 'ACTIVE',
            endDate: { gte: now }
          },
          include: { plan: true }
        });
        
        if (activeSubscription) {
          subscriptionStatus = 'subscribed'; // مشترك
        } else if (user.company.plan === 'TRIAL' && user.company.trialEndDate && new Date(user.company.trialEndDate) > now) {
          subscriptionStatus = 'trial'; // تجريبي
        } else {
          subscriptionStatus = 'expired'; // منتهي
        }

        // Get REAL token usage for this company
        const tokenStats = await prisma.message.aggregate({
          where: {
            role: 'ASSISTANT',
            conversation: { companyId: user.company.id }
          },
          _sum: { tokens: true },
          _count: { id: true }
        });

        const totalTokens = tokenStats._sum.tokens || 0;
        const costUSD = (totalTokens / 1000000) * 0.375;
        const costEGP = costUSD * USD_TO_EGP;

        sanitized.tokenUsage = {
          totalTokens,
          totalMessages: tokenStats._count.id || 0,
          costUSD: costUSD.toFixed(4),
          costEGP: costEGP.toFixed(2)
        };

        // Get real message count
        const messagesUsed = await prisma.message.count({
          where: {
            role: 'ASSISTANT',
            conversation: { companyId: user.company.id }
          }
        });

        // Update messagesUsed
        user.company.messagesUsed = messagesUsed;
        
        // Get message limit from subscription plan if available
        if (activeSubscription && activeSubscription.plan) {
          user.company.messageLimit = activeSubscription.plan.messageLimit;
          sanitized.currentPlan = activeSubscription.plan;
        }
      }
      
      sanitized.subscriptionStatus = subscriptionStatus;
      sanitized.company = user.company;
      sanitized.hasWebsite = !!(user.company?.website && user.company.website.length > 0);
      
      // Check if user has set up their bot
      if (user.company) {
        const [knowledgeBaseCount, channelCount, botIdentity] = await Promise.all([
          prisma.knowledgeBase.count({ where: { companyId: user.company.id } }),
          prisma.channel.count({ where: { companyId: user.company.id, status: 'CONNECTED' } }),
          prisma.botIdentity.findUnique({ where: { companyId: user.company.id } })
        ]);
        
        // Bot is considered "set up" if any of these conditions are true:
        // 1. Has knowledge base entries
        // 2. Has connected channels
        // 3. Has configured bot identity with name
        const hasBotSetup = knowledgeBaseCount > 0 || channelCount > 0 || (botIdentity && botIdentity.botName);
        
        sanitized.botSetup = {
          isSetup: hasBotSetup,
          hasKnowledgeBase: knowledgeBaseCount > 0,
          hasChannels: channelCount > 0,
          hasBotIdentity: !!(botIdentity && botIdentity.botName),
          knowledgeBaseCount,
          channelCount
        };
      } else {
        sanitized.botSetup = {
          isSetup: false,
          hasKnowledgeBase: false,
          hasChannels: false,
          hasBotIdentity: false,
          knowledgeBaseCount: 0,
          channelCount: 0
        };
      }
      
      return sanitized;
    }));

    // Filter by subscription status if requested
    let filteredUsers = enrichedUsers;
    if (filterSubscriptionStatus) {
      filteredUsers = enrichedUsers.filter(u => u.subscriptionStatus === filterSubscriptionStatus);
    }

    return {
      data: filteredUsers,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: filterSubscriptionStatus ? filteredUsers.length : total,
        totalPages: Math.ceil((filterSubscriptionStatus ? filteredUsers.length : total) / limit),
      },
    };
  }

  /**
   * Get user by ID
   */
  async getUserById(id) {
    const user = await executeWithRetry(async () => {
      return await prisma.user.findUnique({
        where: { id },
        include: {
          company: true,
          _count: {
            select: {
              activityLogs: true,
            },
          },
        },
      });
    });

    if (!user) {
      throw new AppError('User not found', 404, 'NOT_FOUND');
    }

    return sanitizeUser(user);
  }

  /**
   * Update user (admin)
   */
  async updateUser(id, data) {
    const user = await executeWithRetry(async () => {
      return await prisma.user.findUnique({
        where: { id },
      });
    });

    if (!user) {
      throw new AppError('User not found', 404, 'NOT_FOUND');
    }

    const updateData = {};

    if (data.name !== undefined) updateData.name = data.name;
    if (data.email !== undefined) updateData.email = data.email;
    if (data.role !== undefined) updateData.role = data.role;
    if (data.isActive !== undefined) updateData.isActive = data.isActive;
    if (data.companyId !== undefined) updateData.companyId = data.companyId;

    const updatedUser = await prisma.user.update({
      where: { id },
      data: updateData,
      include: { company: true },
    });

    logger.info(`User updated by admin: ${id}`);

    return sanitizeUser(updatedUser);
  }

  /**
   * Delete user
   */
  async deleteUser(id) {
    const user = await prisma.user.findUnique({
      where: { id },
    });

    if (!user) {
      throw new AppError('User not found', 404, 'NOT_FOUND');
    }

    if (user.role === ROLES.SUPER_ADMIN) {
      throw new AppError('Cannot delete super admin', 400, 'CANNOT_DELETE_SUPER_ADMIN');
    }

    await prisma.user.delete({
      where: { id },
    });

    logger.info(`User deleted by admin: ${id}`);
  }

  /**
   * Login as another user (impersonation)
   */
  async loginAsUser(targetUserId, adminId) {
    const targetUser = await prisma.user.findUnique({
      where: { id: targetUserId },
      include: { company: true },
    });

    if (!targetUser) {
      throw new AppError('User not found', 404, 'NOT_FOUND');
    }

    if (!targetUser.isActive) {
      throw new AppError('User account is deactivated', 403, 'ACCOUNT_DEACTIVATED');
    }

    // Log the impersonation
    await prisma.activityLog.create({
      data: {
        userId: adminId,
        action: 'ADMIN_LOGIN_AS_USER',
        entity: 'user',
        entityId: targetUserId,
        details: JSON.stringify({ targetEmail: targetUser.email }),
      },
    });

    // Generate tokens for target user
    const tokens = await generateTokenPair(targetUser.id);

    logger.info(`Admin ${adminId} logged in as user ${targetUserId}`);

    return {
      user: sanitizeUser(targetUser),
      ...tokens,
    };
  }
}

export const authService = new AuthService();

