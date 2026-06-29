/**
 * ===========================================
 * Email Service (SMTP Integration)
 * ===========================================
 * Handles email notifications via SMTP
 */

import nodemailer from 'nodemailer';
import { logger } from '../config/logger.js';

class EmailService {
  constructor() {
    this.transporter = null;
    this.fromEmail = process.env.SMTP_FROM_EMAIL || 'noreply@anmka.com';
    this.fromName = process.env.SMTP_FROM_NAME || 'Anmka Platform';
    this.initialized = false;
    
    this.init();
  }

  /**
   * Initialize SMTP transporter
   */
  init() {
    try {
      const smtpHost = process.env.SMTP_HOST;
      const smtpPort = process.env.SMTP_PORT || 587;
      const smtpUser = process.env.SMTP_USER;
      const smtpPass = process.env.SMTP_PASS;

      if (!smtpHost || !smtpUser || !smtpPass) {
        logger.warn('SMTP credentials not configured. Email service disabled.');
        return;
      }

      this.transporter = nodemailer.createTransport({
        host: smtpHost,
        port: parseInt(smtpPort),
        secure: parseInt(smtpPort) === 465, // true for 465, false for other ports
        auth: {
          user: smtpUser,
          pass: smtpPass
        },
        tls: {
          rejectUnauthorized: false
        }
      });

      this.initialized = true;
      logger.info('Email service initialized successfully');

    } catch (error) {
      logger.error('Failed to initialize email service:', error);
    }
  }

  /**
   * Send email
   */
  async sendEmail(options) {
    const {
      to,
      subject,
      html,
      text = null
    } = options;

    if (!this.initialized || !this.transporter) {
      logger.warn('Email service not initialized. Skipping email send.');
      return { success: false, message: 'Email service not configured' };
    }

    try {
      const mailOptions = {
        from: `"${this.fromName}" <${this.fromEmail}>`,
        to,
        subject,
        html,
        text: text || html.replace(/<[^>]*>/g, '') // Strip HTML for text version
      };

      const result = await this.transporter.sendMail(mailOptions);
      
      logger.info('Email sent successfully:', { to, subject, messageId: result.messageId });
      return { success: true, messageId: result.messageId };

    } catch (error) {
      logger.error('Failed to send email:', { to, subject, error: error.message });
      return { success: false, message: error.message };
    }
  }

  /**
   * Get styled email template (website colors - blue/cyan)
   */
  getBaseTemplate(content, title) {
    return `
      <!DOCTYPE html>
      <html dir="rtl">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
      </head>
      <body style="margin: 0; padding: 0; background-color: #0f172a; font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;">
        <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #0f172a; padding: 40px 20px;">
          <tr>
            <td align="center">
              <table width="100%" style="max-width: 600px; margin: 0 auto;">
                <!-- Header -->
                <tr>
                  <td style="background: linear-gradient(135deg, #3b82f6 0%, #06b6d4 100%); padding: 40px; text-align: center; border-radius: 16px 16px 0 0;">
                    <img src="https://workflow.anmka.com/chatbot/logo.png" alt="Anmka" style="width: 60px; height: 60px; border-radius: 12px; margin-bottom: 16px;">
                    <h1 style="color: white; margin: 0; font-size: 24px; font-weight: bold;">${title}</h1>
                  </td>
                </tr>
                
                <!-- Body -->
                <tr>
                  <td style="background: #1e293b; padding: 40px; border: 1px solid #334155; border-top: none;">
                    ${content}
                  </td>
                </tr>
                
                <!-- Footer -->
                <tr>
                  <td style="background: #0f172a; padding: 24px; text-align: center; border-radius: 0 0 16px 16px; border: 1px solid #334155; border-top: none;">
                    <p style="margin: 0; color: #64748b; font-size: 13px;">
                      © 2024 أنمكا - موظف الـ AI الذكي
                    </p>
                    <p style="margin: 8px 0 0; color: #475569; font-size: 12px;">
                      شغال 24 ساعة • بيتكلم مصري • بيبيع لوحده
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </body>
      </html>
    `;
  }

  /**
   * Send welcome email
   */
  async sendWelcomeEmail(email, name) {
    const content = `
      <p style="font-size: 18px; color: #f1f5f9; margin-bottom: 20px;">
        أهلاً بيك <strong style="color: #3b82f6;">${name}</strong> 👋
      </p>
      
      <p style="font-size: 16px; color: #94a3b8; line-height: 1.8; margin-bottom: 20px;">
        شكراً إنك انضممت لمنصة أنمكا! 
        دلوقتي بدأت تجربتك المجانية - يومين و 100 رسالة هدية.
      </p>
      
      <div style="background: rgba(59, 130, 246, 0.1); border: 1px solid rgba(59, 130, 246, 0.3); padding: 24px; border-radius: 12px; margin: 24px 0;">
        <h3 style="color: #f1f5f9; margin-top: 0; font-size: 16px;">🚀 ابدأ دلوقتي:</h3>
        <ul style="color: #94a3b8; line-height: 2.2; margin: 0; padding-right: 20px;">
          <li>اربط واتساب أو فيسبوك</li>
          <li>ضيف منتجاتك</li>
          <li>درّب موظف الـ AI على بيانات شركتك</li>
          <li>خلّيه يبيع لوحده 24 ساعة!</li>
        </ul>
      </div>
      
      <div style="text-align: center; margin: 32px 0;">
        <a href="https://workflow.anmka.com/dashboard" 
           style="background: linear-gradient(135deg, #3b82f6 0%, #06b6d4 100%); 
                  color: white; 
                  padding: 16px 48px; 
                  text-decoration: none; 
                  border-radius: 12px; 
                  font-size: 16px;
                  font-weight: bold;
                  display: inline-block;
                  box-shadow: 0 4px 15px rgba(59, 130, 246, 0.4);">
          ابدأ دلوقتي ←
        </a>
      </div>
      
      <p style="font-size: 14px; color: #64748b; margin-top: 24px; text-align: center;">
        محتاج مساعدة؟ رد على الإيميل ده وهنساعدك!
      </p>
    `;

    return this.sendEmail({
      to: email,
      subject: 'أهلاً بيك في أنمكا! 🎉 - موظف الـ AI الذكي',
      html: this.getBaseTemplate(content, 'أهلاً بيك في أنمكا! 🎉')
    });
  }

  /**
   * Send OTP email
   */
  async sendOtpEmail(email, otp, name = 'المستخدم') {
    const html = `
      <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 600px; margin: 0 auto; direction: rtl; text-align: right;">
        <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 40px; text-align: center; border-radius: 10px 10px 0 0;">
          <h1 style="color: white; margin: 0; font-size: 28px;">رمز التحقق 🔐</h1>
        </div>
        
        <div style="background: #ffffff; padding: 40px; border: 1px solid #e5e5e5; border-top: none;">
          <p style="font-size: 18px; color: #333; margin-bottom: 20px;">
            مرحباً <strong>${name}</strong>،
          </p>
          
          <p style="font-size: 16px; color: #555; line-height: 1.8; margin-bottom: 20px;">
            رمز التحقق الخاص بك هو:
          </p>
          
          <div style="background: #f8f9fa; padding: 25px; border-radius: 8px; margin: 25px 0; text-align: center;">
            <span style="font-size: 36px; font-weight: bold; color: #667eea; letter-spacing: 8px;">
              ${otp}
            </span>
          </div>
          
          <p style="font-size: 14px; color: #888; margin-top: 20px;">
            ⚠️ هذا الرمز صالح لمدة 5 دقائق فقط.
            <br>
            ⚠️ لا تشارك هذا الرمز مع أي شخص.
          </p>
        </div>
        
        <div style="background: #f8f9fa; padding: 20px; text-align: center; border-radius: 0 0 10px 10px; border: 1px solid #e5e5e5; border-top: none;">
          <p style="margin: 0; color: #888; font-size: 14px;">
            © 2024 Anmka Platform. جميع الحقوق محفوظة.
          </p>
        </div>
      </div>
    `;

    return this.sendEmail({
      to: email,
      subject: 'رمز التحقق الخاص بك - Anmka',
      html
    });
  }

  /**
   * Send trial ending email
   */
  async sendTrialEndingEmail(email, name, daysRemaining) {
    const html = `
      <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 600px; margin: 0 auto; direction: rtl; text-align: right;">
        <div style="background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%); padding: 40px; text-align: center; border-radius: 10px 10px 0 0;">
          <h1 style="color: white; margin: 0; font-size: 28px;">تجربتك المجانية تنتهي قريباً! ⏰</h1>
        </div>
        
        <div style="background: #ffffff; padding: 40px; border: 1px solid #e5e5e5; border-top: none;">
          <p style="font-size: 18px; color: #333; margin-bottom: 20px;">
            مرحباً <strong>${name}</strong>،
          </p>
          
          <p style="font-size: 16px; color: #555; line-height: 1.8; margin-bottom: 20px;">
            تجربتك المجانية ستنتهي خلال <strong style="color: #f5576c;">${daysRemaining} ${daysRemaining === 1 ? 'يوم' : 'أيام'}</strong>.
            اشترك الآن للاستمرار في الاستفادة من جميع المميزات.
          </p>
          
          <div style="text-align: center; margin: 30px 0;">
            <a href="https://workflow.anmka.com/chatbot/dashboard/subscriptions" 
               style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); 
                      color: white; 
                      padding: 15px 40px; 
                      text-decoration: none; 
                      border-radius: 8px; 
                      font-size: 16px;
                      display: inline-block;">
              اشترك الآن ➜
            </a>
          </div>
        </div>
        
        <div style="background: #f8f9fa; padding: 20px; text-align: center; border-radius: 0 0 10px 10px; border: 1px solid #e5e5e5; border-top: none;">
          <p style="margin: 0; color: #888; font-size: 14px;">
            © 2024 Anmka Platform. جميع الحقوق محفوظة.
          </p>
        </div>
      </div>
    `;

    return this.sendEmail({
      to: email,
      subject: 'تجربتك المجانية تنتهي قريباً! ⏰ - Anmka',
      html
    });
  }

  /**
   * Send trial ended email
   */
  async sendTrialEndedEmail(email, name) {
    const html = `
      <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 600px; margin: 0 auto; direction: rtl; text-align: right;">
        <div style="background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%); padding: 40px; text-align: center; border-radius: 10px 10px 0 0;">
          <h1 style="color: white; margin: 0; font-size: 28px;">انتهت تجربتك المجانية 😢</h1>
        </div>
        
        <div style="background: #ffffff; padding: 40px; border: 1px solid #e5e5e5; border-top: none;">
          <p style="font-size: 18px; color: #333; margin-bottom: 20px;">
            مرحباً <strong>${name}</strong>،
          </p>
          
          <p style="font-size: 16px; color: #555; line-height: 1.8; margin-bottom: 20px;">
            للأسف، انتهت تجربتك المجانية في أنمكا.
            لكن لا تقلق! يمكنك الاشتراك الآن والاستمرار في بناء روبوت الدردشة الخاص بك.
          </p>
          
          <div style="background: #f8f9fa; padding: 20px; border-radius: 8px; margin: 25px 0;">
            <h3 style="color: #333; margin-top: 0;">مميزات الاشتراك:</h3>
            <ul style="color: #555; line-height: 2;">
              <li>رسائل غير محدودة حسب الباقة</li>
              <li>دعم فني مميز</li>
              <li>تكامل مع واتساب وفيسبوك</li>
              <li>تحليلات متقدمة</li>
            </ul>
          </div>
          
          <div style="text-align: center; margin: 30px 0;">
            <a href="https://workflow.anmka.com/chatbot/dashboard/subscriptions" 
               style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); 
                      color: white; 
                      padding: 15px 40px; 
                      text-decoration: none; 
                      border-radius: 8px; 
                      font-size: 16px;
                      display: inline-block;">
              اشترك الآن ➜
            </a>
          </div>
        </div>
        
        <div style="background: #f8f9fa; padding: 20px; text-align: center; border-radius: 0 0 10px 10px; border: 1px solid #e5e5e5; border-top: none;">
          <p style="margin: 0; color: #888; font-size: 14px;">
            © 2024 Anmka Platform. جميع الحقوق محفوظة.
          </p>
        </div>
      </div>
    `;

    return this.sendEmail({
      to: email,
      subject: 'انتهت تجربتك المجانية - اشترك الآن! - Anmka',
      html
    });
  }

  /**
   * Send payment success email
   */
  async sendPaymentSuccessEmail(email, name, planName, amount) {
    const html = `
      <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 600px; margin: 0 auto; direction: rtl; text-align: right;">
        <div style="background: linear-gradient(135deg, #11998e 0%, #38ef7d 100%); padding: 40px; text-align: center; border-radius: 10px 10px 0 0;">
          <h1 style="color: white; margin: 0; font-size: 28px;">تم تفعيل اشتراكك بنجاح! 🎉</h1>
        </div>
        
        <div style="background: #ffffff; padding: 40px; border: 1px solid #e5e5e5; border-top: none;">
          <p style="font-size: 18px; color: #333; margin-bottom: 20px;">
            مرحباً <strong>${name}</strong>،
          </p>
          
          <p style="font-size: 16px; color: #555; line-height: 1.8; margin-bottom: 20px;">
            شكراً لاشتراكك في باقة <strong style="color: #11998e;">${planName}</strong>!
          </p>
          
          <div style="background: #f8f9fa; padding: 20px; border-radius: 8px; margin: 25px 0;">
            <h3 style="color: #333; margin-top: 0;">تفاصيل الاشتراك:</h3>
            <p style="color: #555; margin: 10px 0;">
              <strong>الباقة:</strong> ${planName}
            </p>
            <p style="color: #555; margin: 10px 0;">
              <strong>المبلغ:</strong> ${amount} جنيه مصري
            </p>
            <p style="color: #555; margin: 10px 0;">
              <strong>التاريخ:</strong> ${new Date().toLocaleDateString('ar-EG')}
            </p>
          </div>
          
          <div style="text-align: center; margin: 30px 0;">
            <a href="https://workflow.anmka.com/chatbot/dashboard" 
               style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); 
                      color: white; 
                      padding: 15px 40px; 
                      text-decoration: none; 
                      border-radius: 8px; 
                      font-size: 16px;
                      display: inline-block;">
              الذهاب للوحة التحكم ➜
            </a>
          </div>
        </div>
        
        <div style="background: #f8f9fa; padding: 20px; text-align: center; border-radius: 0 0 10px 10px; border: 1px solid #e5e5e5; border-top: none;">
          <p style="margin: 0; color: #888; font-size: 14px;">
            © 2024 Anmka Platform. جميع الحقوق محفوظة.
          </p>
        </div>
      </div>
    `;

    return this.sendEmail({
      to: email,
      subject: 'تم تفعيل اشتراكك بنجاح! 🎉 - Anmka',
      html
    });
  }
}

export const emailService = new EmailService();








