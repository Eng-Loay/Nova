/**
 * ===========================================
 * Payment Validation Service
 * ===========================================
 * Validates payment requirements before order confirmation
 * 
 * Rules:
 * - Check product-level payment requirements (requires_payment_before_confirmation)
 * - Check company-level payment rules from Knowledge Base
 * - Verify payment proof (screenshot/transaction_id) if required
 * - Block order confirmation if payment required but not verified
 */

import { prisma } from '../config/database.js';
import { logger } from '../config/logger.js';

class PaymentValidationService {
  /**
   * Validate payment requirements for an order
   * 
   * @param {Object} params
   * @param {string} params.companyId - Company ID
   * @param {string} params.conversationId - Conversation ID
   * @param {Array} params.items - Order items with product info
   * @param {Array} params.customerImages - Images sent by customer (potential payment proof)
   * @returns {Promise<Object>} Validation result
   */
  async validatePaymentRequirements({
    companyId,
    conversationId,
    items = [],
    customerImages = [],
  }) {
    try {
      // Step 1: Check product-level payment requirements
      const productValidation = await this.checkProductPaymentRequirements({
        companyId,
        items,
      });

      // Step 2: Check company-level payment rules from Knowledge Base
      const { aiService } = await import('./ai.service.js');
      const kbRules = await aiService.getPaymentRulesFromKnowledgeBase(companyId);

      // Step 3: Determine if payment is required
      const paymentRequired = this.determinePaymentRequired({
        productValidation,
        kbRules,
      });

      // Step 4: If payment required, verify proof
      if (paymentRequired) {
        const paymentProof = await this.verifyPaymentProof({
          companyId,
          conversationId,
          customerImages,
          requiredAmount: productValidation.totalAmount,
        });

        if (!paymentProof.verified) {
          return {
            valid: false,
            paymentRequired: true,
            reason: paymentProof.reason || 'payment_proof_missing',
            message: paymentProof.message || this.getPaymentRequiredMessage(kbRules),
            requiresTransferScreenshot: true,
          };
        }

        // Payment verified
        return {
          valid: true,
          paymentRequired: true,
          paymentVerified: true,
          verifiedAmount: paymentProof.verifiedAmount,
        };
      }

      // Payment not required (COD allowed)
      return {
        valid: true,
        paymentRequired: false,
        allowsCOD: true,
      };
    } catch (error) {
      logger.error('[PAYMENT VALIDATION] Error validating payment requirements:', error);
      // On error, be safe and require payment verification
      return {
        valid: false,
        paymentRequired: true,
        reason: 'validation_error',
        message: '⚠️ حدث خطأ في التحقق من متطلبات الدفع. يرجى التأكد من إرسال سكرين شوت التحويل إذا كان مطلوباً.',
      };
    }
  }

  /**
   * Check product-level payment requirements
   * 
   * @param {Object} params
   * @param {string} params.companyId - Company ID
   * @param {Array} params.items - Order items
   * @returns {Promise<Object>} Product validation result
   */
  async checkProductPaymentRequirements({ companyId, items = [] }) {
    if (!items || items.length === 0) {
      return {
        requiresPayment: false,
        productsRequiringPayment: [],
        totalAmount: 0,
      };
    }

    try {
      // Extract product names/IDs from items
      const productNames = items
        .map(item => item.name || item.productName)
        .filter(Boolean);

      if (productNames.length === 0) {
        return {
          requiresPayment: false,
          productsRequiringPayment: [],
          totalAmount: 0,
        };
      }

      // Query products from database
      const products = await prisma.product.findMany({
        where: {
          companyId,
          OR: [
            { title: { in: productNames } },
            { externalId: { in: productNames } },
          ],
          inStock: true,
        },
      });

      // Check for products requiring payment
      // Note: We'll add requires_payment_before_confirmation field to schema
      // For now, check metadata field
      const productsRequiringPayment = products.filter(product => {
        // Check metadata for payment requirement
        if (product.metadata) {
          try {
            const metadata = JSON.parse(product.metadata);
            return metadata.requires_payment_before_confirmation === true ||
                   metadata.requiresPaymentBeforeConfirmation === true ||
                   metadata.paymentRequired === true;
          } catch (e) {
            // Ignore parse errors
          }
        }
        return false;
      });

      // Calculate total amount for products requiring payment
      const totalAmount = productsRequiringPayment.reduce((sum, product) => {
        const item = items.find(i => 
          (i.name === product.title || i.name === product.externalId) ||
          (i.productName === product.title || i.productName === product.externalId)
        );
        if (item) {
          const quantity = item.quantity || 1;
          const price = parseFloat(product.price) || 0;
          return sum + (price * quantity);
        }
        return sum;
      }, 0);

      return {
        requiresPayment: productsRequiringPayment.length > 0,
        productsRequiringPayment: productsRequiringPayment.map(p => ({
          id: p.id,
          title: p.title,
          externalId: p.externalId,
        })),
        totalAmount,
      };
    } catch (error) {
      logger.error('[PAYMENT VALIDATION] Error checking product payment requirements:', error);
      return {
        requiresPayment: false,
        productsRequiringPayment: [],
        totalAmount: 0,
      };
    }
  }

  /**
   * Determine if payment is required based on product and KB rules
   * 
   * @param {Object} params
   * @param {Object} params.productValidation - Product validation result
   * @param {Object} params.kbRules - Knowledge Base rules
   * @returns {boolean} True if payment required
   */
  determinePaymentRequired({ productValidation, kbRules }) {
    // Priority 1: If products require payment, payment is required
    if (productValidation.requiresPayment) {
      logger.info('[PAYMENT VALIDATION] Payment required due to product requirements');
      return true;
    }

    // Priority 2: If KB explicitly requires prepaid, payment is required
    if (kbRules.requiresPrepaid && kbRules.requiresTransferScreenshot) {
      logger.info('[PAYMENT VALIDATION] Payment required due to Knowledge Base rules');
      return true;
    }

    // Default: Payment not required (COD allowed)
    return false;
  }

  /**
   * Verify payment proof (screenshot/transaction_id)
   * 
   * @param {Object} params
   * @param {string} params.companyId - Company ID
   * @param {string} params.conversationId - Conversation ID
   * @param {Array} params.customerImages - Images sent by customer
   * @param {number} params.requiredAmount - Required payment amount
   * @returns {Promise<Object>} Payment proof verification result
   */
  async verifyPaymentProof({ companyId, conversationId, customerImages = [], requiredAmount = 0 }) {
    try {
      // Collect ALL images from conversation
      const allMessages = await prisma.message.findMany({
        where: { conversationId },
        orderBy: { createdAt: 'desc' },
        take: 50,
      });

      const allImagesFromConversation = [];
      for (const msg of allMessages) {
        if (msg.metadata) {
          try {
            const metadata = JSON.parse(msg.metadata);
            const possibleImageUrl = metadata.imageUrl || 
                                    metadata.image_url || 
                                    metadata.image || 
                                    metadata.mediaInfo?.url ||
                                    metadata.mediaInfo?.imageUrl;
            if (possibleImageUrl && typeof possibleImageUrl === 'string') {
              if (possibleImageUrl.startsWith('data:image') || 
                  possibleImageUrl.startsWith('http://') || 
                  possibleImageUrl.startsWith('https://') ||
                  possibleImageUrl.startsWith('/') ||
                  possibleImageUrl.length > 100) {
                allImagesFromConversation.push(possibleImageUrl);
              }
            }
          } catch (e) {
            // Ignore parse errors
          }
        }
      }

      // Combine all images
      const allImages = [...(customerImages || []), ...allImagesFromConversation];
      const uniqueImages = [...new Set(allImages)];

      if (uniqueImages.length === 0) {
        return {
          verified: false,
          reason: 'no_payment_proof',
          message: 'لم يتم العثور على إثبات دفع (سكرين شوت التحويل)',
        };
      }

      logger.info(`[PAYMENT VALIDATION] Found ${uniqueImages.length} payment proof image(s), verifying authenticity...`);

      // CRITICAL: Use AI Vision to verify the screenshot is a real transfer proof
      // and that the amount matches the required amount
      const { aiService } = await import('./ai.service.js');
      
      // Get company for OpenAI client
      const company = await prisma.company.findUnique({
        where: { id: companyId }
      });

      if (!company) {
        return {
          verified: false,
          reason: 'company_not_found',
          message: 'لم يتم العثور على بيانات الشركة',
        };
      }

      // Verify the payment screenshot using AI Vision
      const verificationResult = await aiService.verifyPaymentScreenshot({
        company,
        conversationId,
        images: uniqueImages
      });

      if (!verificationResult.verified) {
        logger.warn(`[PAYMENT VALIDATION] ❌ Screenshot verification failed: ${verificationResult.reason}`);
        return {
          verified: false,
          reason: verificationResult.reason || 'verification_failed',
          message: verificationResult.message || 'فشل التحقق من صورة التحويل',
        };
      }

      logger.info(`[PAYMENT VALIDATION] ✅ Payment verified - Amount: ${verificationResult.amount}`);
      
      return {
        verified: true,
        verifiedAmount: verificationResult.amount || requiredAmount,
        proofImages: uniqueImages,
        transferNumber: verificationResult.transferNumber,
        bankName: verificationResult.bankName,
      };
    } catch (error) {
      logger.error('[PAYMENT VALIDATION] Error verifying payment proof:', error);
      return {
        verified: false,
        reason: 'verification_error',
        message: 'حدث خطأ في التحقق من إثبات الدفع',
      };
    }
  }

  /**
   * Get payment required message
   * 
   * @param {Object} kbRules - Knowledge Base rules
   * @returns {string} Message to show to customer
   */
  getPaymentRequiredMessage(kbRules) {
    if (kbRules.requiresPrepaid && kbRules.requiresTransferScreenshot) {
      return `⚠️ **الدفع مطلوب قبل تأكيد الطلب**

عشان نقدر نكمل الطلب، محتاجين منك:
• سكرين شوت للتحويل البنكي

**مش هنقدر نكمل الطلب بدون التحقق من الدفع** 💳

من فضلك ابعت صورة التحويل عشان نقدر نتمم الطلب! 📸`;
    }

    return `⚠️ **الدفع مطلوب قبل تأكيد الطلب**

يرجى إتمام عملية الدفع قبل تأكيد الطلب.`;
  }
}

export const paymentValidationService = new PaymentValidationService();
export { PaymentValidationService };

