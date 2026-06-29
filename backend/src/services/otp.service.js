/**
 * ===========================================
 * OTP Service (SMSMisr OTP API Integration)
 * ===========================================
 */

import axios from 'axios';
import { prisma } from '../config/database.js';
import { logger } from '../config/logger.js';

class OtpService {
  constructor() {
    this.baseUrl = 'https://smsmisr.com/api/OTP/';
    this.username = process.env.SMSMISR_USERNAME || '';
    this.password = process.env.SMSMISR_PASSWORD || '';
    this.sender = process.env.SMSMISR_OTP_SENDER || 'b611afb996655a94c8e942a823f1421de42bf8335d24ba1f84c437b2ab11ca27';
    this.environment = process.env.SMSMISR_ENV || '2'; // 1=production, 2=test
    
    // OTP Templates
    this.templates = {
      verify: 'e83faf6025ec41d0f40256d2812629f5fa9291d05c8322f31eea834302501da8', // كود التحقق الخاص بك هو XXXXXXXXXX
      login: '9b04deada138c009fa6a39ee1ca37c476e1501fbfefb8b72b14a90fe8e863dbe', // كود التحقق (OTP) الخاص بك هو
      password: '3c37cb381ffcc7c0254a0d9373afaa265921ba495ad942de6c7b6f4f8bb56847' // كلمة المرور لمرة واحدة لحسابك هى
    };
  }

  /**
   * Response codes from SMSMisr OTP API
   */
  static RESPONSE_CODES = {
    4901: 'Success',
    4903: 'Invalid username/password',
    4904: 'Invalid sender',
    4905: 'Invalid mobile',
    4906: 'Insufficient Credit',
    4907: 'Server updating',
    4908: 'Invalid OTP',
    4909: 'Invalid Template Token',
    4912: 'Invalid Environment'
  };

  /**
   * Generate random OTP code
   */
  generateOtpCode(length = 6) {
    let code = '';
    for (let i = 0; i < length; i++) {
      code += Math.floor(Math.random() * 10);
    }
    return code;
  }

  /**
   * Send OTP via SMSMisr API
   */
  async sendOtp(phone, type = 'verify', userId = null) {
    try {
      const formattedPhone = this.formatPhoneNumber(phone);
      if (!formattedPhone) {
        throw new Error('Invalid phone number');
      }

      const otpCode = this.generateOtpCode();
      const template = this.templates[type] || this.templates.verify;

      // Build API URL
      const params = new URLSearchParams({
        environment: this.environment,
        username: this.username,
        password: this.password,
        sender: this.sender,
        mobile: formattedPhone,
        template: template,
        otp: otpCode
      });

      const url = `${this.baseUrl}?${params.toString()}`;

      logger.info(`Sending OTP to ${formattedPhone}`);
      
      const response = await axios.post(url);
      logger.info('SMSMisr OTP Response:', response.data);
      const responseCode = response.data?.Code || response.data?.code || response.data;
      const success = responseCode === 4901 || responseCode === '4901';

      if (!success) {
        const errorMessage = OtpService.RESPONSE_CODES[responseCode] || 'Unknown error';
        logger.error(`OTP failed: ${errorMessage}`, { phone: formattedPhone, code: responseCode });
        throw new Error(errorMessage);
      }

      // Store OTP in database
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes
      
      // Delete previous unused OTPs for this phone
      await prisma.otpCode.deleteMany({
        where: {
          phone: formattedPhone,
          isUsed: false
        }
      });

      // Create new OTP record
      await prisma.otpCode.create({
        data: {
          userId,
          phone: formattedPhone,
          code: otpCode,
          type: type === 'verify' ? 'PHONE_VERIFY' : type === 'login' ? 'LOGIN' : 'PASSWORD_RESET',
          expiresAt
        }
      });

      logger.info(`OTP sent successfully to ${formattedPhone}`);
      
      return {
        success: true,
        message: 'OTP sent successfully',
        expiresAt
      };

    } catch (error) {
      logger.error('Failed to send OTP:', error.message);
      throw error;
    }
  }

  /**
   * Verify OTP code
   */
  async verifyOtp(phone, code, type = 'verify') {
    try {
      const formattedPhone = this.formatPhoneNumber(phone);
      if (!formattedPhone) {
        throw new Error('Invalid phone number');
      }

      const otpType = type === 'verify' ? 'PHONE_VERIFY' : type === 'login' ? 'LOGIN' : 'PASSWORD_RESET';

      // Find valid OTP
      const otpRecord = await prisma.otpCode.findFirst({
        where: {
          phone: formattedPhone,
          code,
          type: otpType,
          isUsed: false,
          expiresAt: { gt: new Date() }
        }
      });

      if (!otpRecord) {
        return {
          success: false,
          message: 'Invalid or expired OTP'
        };
      }

      // Mark as used
      await prisma.otpCode.update({
        where: { id: otpRecord.id },
        data: { isUsed: true }
      });

      // If verifying phone, update user
      if (type === 'verify' && otpRecord.userId) {
        await prisma.user.update({
          where: { id: otpRecord.userId },
          data: { phoneVerified: true }
        });
      }

      logger.info(`OTP verified successfully for ${formattedPhone}`);
      
      return {
        success: true,
        message: 'OTP verified successfully',
        userId: otpRecord.userId
      };

    } catch (error) {
      logger.error('Failed to verify OTP:', error.message);
      throw error;
    }
  }

  /**
   * Resend OTP
   */
  async resendOtp(phone, type = 'verify', userId = null) {
    // Check if we can resend (60 seconds cooldown)
    const formattedPhone = this.formatPhoneNumber(phone);
    
    const recentOtp = await prisma.otpCode.findFirst({
      where: {
        phone: formattedPhone,
        createdAt: { gt: new Date(Date.now() - 60 * 1000) }
      }
    });

    if (recentOtp) {
      const waitTime = Math.ceil((recentOtp.createdAt.getTime() + 60000 - Date.now()) / 1000);
      throw new Error(`Please wait ${waitTime} seconds before requesting a new OTP`);
    }

    return this.sendOtp(phone, type, userId);
  }

  /**
   * Format phone number
   */
  formatPhoneNumber(phone) {
    if (!phone) return null;
    
    let cleaned = phone.toString().replace(/\D/g, '');
    
    // Handle Egyptian numbers
    // If starts with 020 (country code with leading 0), remove the leading 0
    if (cleaned.startsWith('020')) {
      cleaned = cleaned.substring(1); // Remove leading 0, keep 20xxxxx
    }
    // If starts with 0 (local format), replace 0 with 20
    else if (cleaned.startsWith('0')) {
      cleaned = '20' + cleaned.substring(1);
    }
    // If doesn't start with 20 and is 10 digits (local without 0), add 20
    else if (!cleaned.startsWith('20') && cleaned.length === 10) {
      cleaned = '20' + cleaned;
    }
    
    // Egyptian mobile numbers should be exactly 12 digits (20 + 10 digits)
    if (cleaned.length !== 12 || !cleaned.startsWith('20')) {
      // Allow international numbers (10-15 digits)
      if (cleaned.length < 10 || cleaned.length > 15) {
        return null;
      }
    }
    
    return cleaned;
  }
}

export const otpService = new OtpService();


