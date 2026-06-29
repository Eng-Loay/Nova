/**
 * ===========================================
 * SMS Service (SMSMisr Integration)
 * ===========================================
 * Handles SMS notifications via SMSMisr API
 * With retry logic, fallback handling, and detailed error logging
 */

import axios from 'axios';
import { prisma } from '../config/database.js';
import { logger } from '../config/logger.js';

class SmsService {
  constructor() {
    this.baseUrl = 'https://smsmisr.com/api/SMS/';
    this.otpUrl = 'https://smsmisr.com/api/OTP/';
    this.username = process.env.SMSMISR_USERNAME || '';
    this.password = process.env.SMSMISR_PASSWORD || '';
    this.sender = process.env.SMSMISR_SENDER || 'Anmka';
    this.otpSender = process.env.SMSMISR_OTP_SENDER || '';
    this.environment = process.env.SMSMISR_ENV || '2'; // 1=production, 2=test
    
    // Retry configuration
    this.maxRetries = 3;
    this.retryDelays = [1000, 3000, 5000]; // 1s, 3s, 5s
    
    logger.info('SMS Service initialized', { 
      hasUsername: !!this.username, 
      hasPassword: !!this.password,
      hasSender: !!this.sender,
      environment: this.environment,
      maxRetries: this.maxRetries
    });
  }

  /**
   * Response codes from SMSMisr
   */
  static RESPONSE_CODES = {
    1901: 'Success',
    1902: 'Invalid username or password',
    1903: 'Insufficient credit',
    1904: 'Invalid sender',
    1905: 'Invalid mobile number',
    1906: 'Service temporarily unavailable',
    1907: 'Invalid message text',
    1908: 'Invalid language',
    1909: 'Connection error'
  };

  /**
   * Language codes
   * 1 = English
   * 2 = Arabic
   * 3 = Unicode
   */
  static LANGUAGE_CODES = {
    en: '1',
    ar: '2',
    unicode: '3'
  };

  /**
   * Send SMS message with automatic retry
   */
  async sendSms(options) {
    const {
      phone,
      message,
      language = 'ar',
      companyId = null,
      type = 'general'
    } = options;

    // Format phone number (ensure it starts with country code)
    const formattedPhone = this.formatPhoneNumber(phone);
    
    if (!formattedPhone) {
      logger.error('Invalid phone number:', phone);
      await this.logSms({
        companyId,
        phone: phone || 'INVALID',
        message,
        type,
        status: 'failed',
        response: JSON.stringify({ error: 'Invalid phone number' }),
        errorMessage: 'Invalid phone number format'
      });
      return { success: false, code: 'INVALID_PHONE', message: 'Invalid phone number' };
    }

    return this.sendSmsWithRetry(formattedPhone, message, language, companyId, type);
  }

  /**
   * Internal method to send SMS with retry logic
   */
  async sendSmsWithRetry(formattedPhone, message, language, companyId, type, retryCount = 0) {
    try {
      // Determine language code
      const languageCode = SmsService.LANGUAGE_CODES[language] || '2';

      logger.info('Sending SMS:', { 
        phone: formattedPhone, 
        type,
        retryCount,
        hasCredentials: !!(this.username && this.password),
        sender: this.sender,
        environment: this.environment
      });

      // Build request data for POST (JSON body)
      const requestData = {
        environment: this.environment,
        username: this.username,
        password: this.password,
        language: languageCode,
        sender: this.sender,
        mobile: formattedPhone,
        message: message
      };

      // SMSMisr API requires POST with JSON body
      let response;
      let lastError = null;
      
      // Try JSON POST first
      try {
        response = await axios.post(this.baseUrl, requestData, {
          headers: { 'Content-Type': 'application/json' },
          timeout: 30000
        });
      } catch (postError) {
        lastError = postError;
        // If POST with JSON fails, try POST with form-urlencoded
        logger.warn(`POST JSON failed (attempt ${retryCount + 1}), trying form-urlencoded:`, postError.message);
        try {
          const params = new URLSearchParams(requestData);
          response = await axios.post(this.baseUrl, params.toString(), {
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            timeout: 30000
          });
        } catch (formError) {
          lastError = formError;
          throw formError; // Will be caught by outer catch for retry
        }
      }
      
      logger.info('SMS API Response:', response.data);
      
      const responseCode = response.data?.code || response.data?.Code || response.data;
      const success = responseCode === 1901 || responseCode === '1901' || 
                      String(responseCode) === '1901' || 
                      response.data?.SMSID; // Alternative success indicator

      // Log SMS (convert response to string for database)
      const responseString = typeof response.data === 'object' 
        ? JSON.stringify(response.data) 
        : String(response.data || '');
      
      await this.logSms({
        companyId,
        phone: formattedPhone,
        message,
        type,
        status: success ? 'sent' : 'failed',
        response: responseString,
        retryCount
      });

      if (!success) {
        const errorMessage = SmsService.RESPONSE_CODES[responseCode] || 
                            response.data?.message || 
                            'Unknown error';
        logger.error(`SMS failed: ${errorMessage}`, { 
          phone: formattedPhone, 
          code: responseCode, 
          response: response.data,
          retryCount 
        });
        
        // Check if should retry
        if (this.shouldRetry(responseCode, retryCount)) {
          return this.scheduleRetry(formattedPhone, message, language, companyId, type, retryCount);
        }
        
        return { success: false, code: responseCode, message: errorMessage };
      }

      logger.info(`SMS sent successfully to ${formattedPhone}`, { 
        smsId: response.data?.SMSID,
        retryCount 
      });
      return { success: true, code: responseCode, message: 'Message sent successfully', smsId: response.data?.SMSID };

    } catch (error) {
      logger.error('SMS sending failed:', { 
        error: error.message, 
        response: error.response?.data,
        phone: formattedPhone,
        retryCount 
      });
      
      // Check if should retry
      if (this.shouldRetryError(error, retryCount)) {
        return this.scheduleRetry(formattedPhone, message, language, companyId, type, retryCount);
      }
      
      // Ensure response is always a string for database
      let errorResponseString;
      try {
        errorResponseString = JSON.stringify({ 
          error: error.message, 
          details: error.response?.data || null 
        });
      } catch (stringifyError) {
        errorResponseString = JSON.stringify({ error: error.message });
      }
      
      await this.logSms({
        companyId,
        phone: formattedPhone,
        message,
        type,
        status: 'error',
        response: errorResponseString,
        retryCount,
        errorMessage: error.message
      });

      // Don't throw error, return failure instead to not block registration
      return { success: false, code: 'ERROR', message: error.message };
    }
  }

  /**
   * Check if SMS should be retried based on response code
   */
  shouldRetry(responseCode, retryCount) {
    if (retryCount >= this.maxRetries) return false;
    
    // Response codes that warrant retry
    const retryableCodes = [
      1906, // Service temporarily unavailable
      1909  // Connection error
    ];
    
    return retryableCodes.includes(parseInt(responseCode));
  }

  /**
   * Check if error warrants retry
   */
  shouldRetryError(error, retryCount) {
    if (retryCount >= this.maxRetries) return false;
    
    const errorMessage = (error.message || '').toLowerCase();
    
    // Network/timeout errors are retryable
    const retryableErrors = ['timeout', 'network', 'econnreset', 'econnrefused', 'etimedout'];
    return retryableErrors.some(e => errorMessage.includes(e));
  }

  /**
   * Schedule a retry with delay
   */
  async scheduleRetry(formattedPhone, message, language, companyId, type, currentRetry) {
    const delay = this.retryDelays[currentRetry] || this.retryDelays[this.retryDelays.length - 1];
    logger.info(`Scheduling SMS retry ${currentRetry + 1} in ${delay}ms for ${formattedPhone}`);
    
    return new Promise((resolve) => {
      setTimeout(async () => {
        const result = await this.sendSmsWithRetry(
          formattedPhone, 
          message, 
          language, 
          companyId, 
          type, 
          currentRetry + 1
        );
        resolve(result);
      }, delay);
    });
  }

  /**
   * Send bulk SMS to multiple numbers
   */
  async sendBulkSms(options) {
    const {
      phones,
      message,
      language = 'ar',
      companyId = null,
      type = 'bulk'
    } = options;

    // SMSMisr supports up to 5000 numbers per request
    const MAX_NUMBERS = 5000;
    const results = [];

    // Split into batches if needed
    const batches = [];
    for (let i = 0; i < phones.length; i += MAX_NUMBERS) {
      batches.push(phones.slice(i, i + MAX_NUMBERS));
    }

    for (const batch of batches) {
      try {
        const formattedPhones = batch
          .map(p => this.formatPhoneNumber(p))
          .filter(p => p !== null)
          .join(',');

        const languageCode = SmsService.LANGUAGE_CODES[language] || '2';

        const params = new URLSearchParams({
          environment: this.environment,
          username: this.username,
          password: this.password,
          language: languageCode,
          sender: this.sender,
          mobile: formattedPhones,
          message: message
        });

        const url = `${this.baseUrl}?${params.toString()}`;
        const response = await axios.post(url);

        const responseCode = response.data?.code || response.data;
        const success = responseCode === 1901 || responseCode === '1901';

        results.push({
          phones: batch,
          success,
          code: responseCode,
          message: SmsService.RESPONSE_CODES[responseCode] || 'Unknown'
        });

        // Log bulk SMS
        await this.logSms({
          companyId,
          phone: `BULK:${batch.length} numbers`,
          message,
          type,
          status: success ? 'sent' : 'failed',
          response: response.data
        });

      } catch (error) {
        results.push({
          phones: batch,
          success: false,
          error: error.message
        });
      }
    }

    return results;
  }

  /**
   * Format phone number for SMS
   */
  formatPhoneNumber(phone) {
    if (!phone) return null;

    // Remove all non-digit characters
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

  /**
   * Log SMS to database with retry tracking
   */
  async logSms(data) {
    try {
      // Ensure response is always a string
      let responseString = data.response;
      if (responseString && typeof responseString === 'object') {
        try {
          responseString = JSON.stringify(responseString);
        } catch (e) {
          responseString = String(responseString);
        }
      } else if (responseString !== null && responseString !== undefined) {
        responseString = String(responseString);
      }
      
      await prisma.smsLog.create({
        data: {
          companyId: data.companyId,
          phone: data.phone,
          message: data.message,
          type: data.type,
          status: data.status,
          response: responseString || null,
          retryCount: data.retryCount || 0,
          lastRetryAt: data.retryCount > 0 ? new Date() : null,
          errorMessage: data.errorMessage || null
        }
      });
    } catch (error) {
      logger.error('Failed to log SMS:', error);
    }
  }

  /**
   * Send welcome SMS (shortened)
   */
  async sendWelcomeSms(phone, name, companyId = null) {
    const message = `مرحباً ${name}! تم تسجيلك في أنمكا بنجاح.`;
    
    return this.sendSms({
      phone,
      message,
      language: 'ar',
      companyId,
      type: 'welcome'
    });
  }

  /**
   * Send trial ending SMS
   */
  async sendTrialEndingSms(phone, name, daysRemaining, companyId = null) {
    const message = `مرحباً ${name}!\nتجربتك المجانية ستنتهي خلال ${daysRemaining} أيام.\nاشترك الآن للاستمرار في استخدام أنمكا.\nhttps://workflow.anmka.com/chatbot/dashboard/subscriptions`;
    
    return this.sendSms({
      phone,
      message,
      language: 'ar',
      companyId,
      type: 'trial_ending'
    });
  }

  /**
   * Send trial ended SMS
   */
  async sendTrialEndedSms(phone, name, companyId = null) {
    const message = `مرحباً ${name}!\nانتهت تجربتك المجانية في أنمكا.\nاشترك الآن لمتابعة استخدام خدماتنا:\nhttps://workflow.anmka.com/chatbot/dashboard/subscriptions`;
    
    return this.sendSms({
      phone,
      message,
      language: 'ar',
      companyId,
      type: 'trial_ended'
    });
  }

  /**
   * Send subscription expiring SMS
   */
  async sendSubscriptionExpiringSms(phone, name, daysRemaining, companyId = null) {
    const message = `مرحباً ${name}!\nاشتراكك في أنمكا سينتهي خلال ${daysRemaining} أيام.\nجدد اشتراكك الآن:\nhttps://workflow.anmka.com/chatbot/dashboard/subscriptions`;
    
    return this.sendSms({
      phone,
      message,
      language: 'ar',
      companyId,
      type: 'subscription_expiring'
    });
  }

  /**
   * Send subscription expired SMS
   */
  async sendSubscriptionExpiredSms(phone, name, companyId = null) {
    const message = `مرحباً ${name}!\nانتهى اشتراكك في أنمكا.\nجدد الآن للاستمرار في استخدام خدماتنا:\nhttps://workflow.anmka.com/chatbot/dashboard/subscriptions`;
    
    return this.sendSms({
      phone,
      message,
      language: 'ar',
      companyId,
      type: 'subscription_expired'
    });
  }

  /**
   * Send message limit warning SMS
   */
  async sendMessageLimitWarningSms(phone, name, messagesRemaining, companyId = null) {
    const message = `مرحباً ${name}!\nتبقى لديك ${messagesRemaining} رسالة فقط هذا الشهر.\nقم بترقية خطتك للحصول على المزيد:\nhttps://workflow.anmka.com/chatbot/dashboard/subscriptions`;
    
    return this.sendSms({
      phone,
      message,
      language: 'ar',
      companyId,
      type: 'message_limit_warning'
    });
  }

  /**
   * Send payment success SMS (shortened to save credit)
   */
  async sendPaymentSuccessSms(phone, name, planName, companyId = null) {
    // Short message to save SMS credit
    const message = `تم تفعيل اشتراك ${planName} بنجاح! 🎉 شكراً لاختيارك أنمكا`;
    
    return this.sendSms({
      phone,
      message,
      language: 'ar',
      companyId,
      type: 'payment_success'
    });
  }

  /**
   * Send subscription activation SMS (very short)
   */
  async sendSubscriptionActivatedSms(phone, name, planName, companyId = null) {
    // Very short message to minimize SMS credit usage
    const message = `تم تفعيل اشتراك ${planName} بنجاح! 🎉`;
    
    return this.sendSms({
      phone,
      message,
      language: 'ar',
      companyId,
      type: 'subscription_activated'
    });
  }

  /**
   * Check if SMS rate limit exceeded for phone number
   * Returns true if rate limited (should NOT send)
   */
  async isRateLimited(phone, type = 'otp', limitMinutes = 2) {
    try {
      const formattedPhone = this.formatPhoneNumber(phone);
      if (!formattedPhone) return false;

      // Check for recent SMS of same type to same number
      const recentSms = await prisma.smsLog.findFirst({
        where: {
          phone: formattedPhone,
          type: type,
          status: 'sent',
          createdAt: {
            gte: new Date(Date.now() - limitMinutes * 60 * 1000)
          }
        },
        orderBy: { createdAt: 'desc' }
      });

      if (recentSms) {
        logger.warn(`SMS rate limited for ${formattedPhone}, last sent: ${recentSms.createdAt}`);
        return true;
      }

      return false;
    } catch (error) {
      logger.error('Rate limit check failed:', error);
      return false; // Allow on error
    }
  }

  /**
   * Send OTP SMS using SMSMisr OTP API (with rate limiting and retry)
   */
  async sendOtpSms(phone, otp, companyId = null) {
    const formattedPhone = this.formatPhoneNumber(phone);
    
    if (!formattedPhone) {
      logger.error('Invalid phone number for OTP:', phone);
      await this.logSms({
        companyId,
        phone: phone || 'INVALID',
        message: `OTP: ${otp}`,
        type: 'otp',
        status: 'failed',
        response: JSON.stringify({ error: 'Invalid phone number' }),
        errorMessage: 'Invalid phone number format'
      });
      return { success: false, message: 'Invalid phone number' };
    }

    // Check rate limit (2 minutes between OTP messages)
    if (await this.isRateLimited(formattedPhone, 'otp', 2)) {
      logger.warn(`OTP rate limited for ${formattedPhone}`);
      return { 
        success: false, 
        message: 'Rate limited. Please wait before requesting another code.',
        rateLimited: true 
      };
    }

    return this.sendOtpWithRetry(formattedPhone, otp, companyId);
  }

  /**
   * Internal method to send OTP with retry logic
   */
  async sendOtpWithRetry(formattedPhone, otp, companyId, retryCount = 0) {
    try {
      // Shortened OTP message
      const otpMessage = `رمز أنمكا: ${otp}`;
      
      const requestData = {
        environment: this.environment,
        username: this.username,
        password: this.password,
        sender: this.otpSender || this.sender,
        mobile: formattedPhone,
        template: 'رمز أنمكا: $otp',
        otp: otp
      };

      logger.info('Sending OTP SMS:', { phone: formattedPhone, retryCount });

      let response;
      let otpApiSuccess = false;

      // Try OTP API endpoint first
      try {
        response = await axios.post(this.otpUrl, requestData, {
          headers: { 'Content-Type': 'application/json' },
          timeout: 30000
        });
        
        logger.info('OTP API Response:', response.data);
        
        const responseCode = response.data?.code || response.data?.Code;
        otpApiSuccess = responseCode === 4901 || responseCode === '4901' || 
                        String(responseCode) === '4901' || response.data?.SMSID;

        if (otpApiSuccess) {
          await this.logSms({
            companyId,
            phone: formattedPhone,
            message: otpMessage,
            type: 'otp',
            status: 'sent',
            response: JSON.stringify(response.data),
            retryCount
          });
          return { success: true, message: 'OTP sent successfully' };
        }
        
        // OTP API returned but not success - check if retryable
        if (this.shouldRetryOtp(responseCode, retryCount)) {
          logger.warn(`OTP API returned error code ${responseCode}, scheduling retry`);
          return this.scheduleOtpRetry(formattedPhone, otp, companyId, retryCount);
        }
      } catch (otpError) {
        logger.warn(`OTP API failed (attempt ${retryCount + 1}):`, otpError.message);
        
        // Check if error is retryable
        if (this.shouldRetryError(otpError, retryCount)) {
          return this.scheduleOtpRetry(formattedPhone, otp, companyId, retryCount);
        }
      }

      // Fallback to regular SMS API
      logger.info('Falling back to regular SMS API for OTP');
      const smsResult = await this.sendSmsWithRetry(
        formattedPhone, 
        otpMessage, 
        'unicode', 
        companyId, 
        'otp',
        0 // Reset retry count for fallback
      );

      return smsResult;

    } catch (error) {
      logger.error('OTP SMS failed:', { 
        error: error.message, 
        phone: formattedPhone,
        retryCount 
      });
      
      // Log the failure
      await this.logSms({
        companyId,
        phone: formattedPhone,
        message: `OTP: ${otp}`,
        type: 'otp',
        status: 'error',
        response: JSON.stringify({ error: error.message }),
        retryCount,
        errorMessage: error.message
      });

      return { success: false, message: error.message };
    }
  }

  /**
   * Check if OTP should be retried based on response code
   */
  shouldRetryOtp(responseCode, retryCount) {
    if (retryCount >= this.maxRetries) return false;
    
    // OTP API response codes that warrant retry
    const retryableCodes = [
      4907, // Server updating
    ];
    
    return retryableCodes.includes(parseInt(responseCode));
  }

  /**
   * Schedule OTP retry with delay
   */
  async scheduleOtpRetry(formattedPhone, otp, companyId, currentRetry) {
    const delay = this.retryDelays[currentRetry] || this.retryDelays[this.retryDelays.length - 1];
    logger.info(`Scheduling OTP retry ${currentRetry + 1} in ${delay}ms for ${formattedPhone}`);
    
    return new Promise((resolve) => {
      setTimeout(async () => {
        const result = await this.sendOtpWithRetry(
          formattedPhone, 
          otp, 
          companyId, 
          currentRetry + 1
        );
        resolve(result);
      }, delay);
    });
  }

  /**
   * Check SMS balance
   */
  async checkBalance() {
    try {
      const params = new URLSearchParams({
        environment: this.environment,
        username: this.username,
        password: this.password,
        request: 'status'
      });

      const response = await axios.get(`${this.baseUrl}?${params.toString()}`);
      return response.data;

    } catch (error) {
      logger.error('Failed to check SMS balance:', error);
      throw error;
    }
  }
}

export const smsService = new SmsService();

