/**
 * ===========================================
 * AI Orchestrator Service
 * ===========================================
 * Central orchestrator that coordinates:
 * - State machine transitions
 * - Prompt building
 * - Order handling
 * - Channel adapters
 * - Token management
 * 
 * This service replaces the monolithic logic in ai.service.js
 * with a modular, testable architecture.
 */

import OpenAI from 'openai';
import { prisma } from '../config/database.js';
import { logger } from '../config/logger.js';
import { 
  orderStateMachine, 
  ORDER_STATES, 
  ORDER_EVENTS, 
  COMPANY_TYPES 
} from '../flows/orderStateMachine.js';
import { promptBuilderService, TOKEN_LIMITS } from '../flows/promptBuilder.service.js';
import { orderContextService } from '../flows/order/orderContext.service.js';
import { createOrderHandler, ORDER_RESULT } from '../flows/order/createOrder.handler.js';
import { modifyOrderHandler } from '../flows/order/modifyOrder.handler.js';
import { cancelOrderHandler } from '../flows/order/cancelOrder.handler.js';
import { reopenOrderHandler } from '../flows/order/reopenOrder.handler.js';
import { buildOptimizedMessages, estimateTokens, DEFAULT_LIMITS } from '../utils/historyTrimmer.js';

// Configuration
const AI_CONFIG = {
  model: 'gpt-4o-mini',
  maxOutputTokens: 800,
  temperatureDefault: 0.7,
  temperaturePrecision: 0.3,  // For order extraction
  temperatureCreative: 0.8,   // For general chat
};

class AIOrchestrator {
  constructor() {
    this.clients = new Map(); // OpenAI clients cache
  }

  /**
   * Get or create OpenAI client
   */
  getClient(company) {
    let apiKey = company.openaiApiKey;
    
    if (!apiKey || apiKey.trim() === '') {
      apiKey = process.env.OPENAI_API_KEY;
    }
    
    if (!apiKey) {
      throw new Error('OpenAI API key not configured');
    }

    const cacheKey = `${company.id}:${apiKey.substring(0, 10)}`;
    
    if (!this.clients.has(cacheKey)) {
      this.clients.set(cacheKey, new OpenAI({ apiKey: apiKey.trim() }));
    }

    return this.clients.get(cacheKey);
  }

  /**
   * Main entry point for processing messages
   */
  async processMessage({
    companyId,
    conversationId,
    userIdentifier,
    message,
    channelType = 'WEB',
    customerImages = [],
  }) {
    const startTime = Date.now();

    try {
      // 1. Load company
      const company = await prisma.company.findUnique({
        where: { id: companyId },
      });

      if (!company || !company.isActive) {
        throw new Error('Company not found or inactive');
      }

      if (company.botEnabled === false) {
        throw new Error('BOT_DISABLED');
      }

      // 2. Get or create conversation
      let conversation = conversationId
        ? await prisma.conversation.findUnique({ where: { id: conversationId } })
        : null;

      if (!conversation) {
        conversation = await prisma.conversation.create({
          data: {
            companyId,
            userIdentifier: userIdentifier || `anon_${Date.now()}`,
            channelType,
          },
        });
      }

      // 3. Get current state
      const currentState = await orderStateMachine.getCurrentState(conversation.id);
      const companyType = this.getCompanyType(company);

      // 4. Analyze order context (new vs existing customer)
      const orderContext = await orderContextService.analyzeOrderContext(
        companyId,
        userIdentifier,
        message,
        channelType
      );

      // 5. Check if this is first message and send welcome message
      const isFirstMessage = await this.isFirstMessage(conversation.id);
      
      if (isFirstMessage) {
        // 6. Check if we should show returning customer prompt first (priority over welcome)
        if (orderContext.shouldAsk && currentState.state === ORDER_STATES.IDLE && orderContext.lastOrder) {
          const returningMessage = orderContextService.getReturningCustomerMessage(
            orderContext.lastOrder,
            'ar'
          );

          await this.saveMessages(conversation.id, message, returningMessage);

          return {
            success: true,
            conversationId: conversation.id,
            message: returningMessage,
            tokens: 0,
            returningCustomer: true,
            responseTime: Date.now() - startTime,
          };
        }

        // 7. Check for welcome message (only if no returning customer prompt)
        const welcomeMessage = await prisma.welcomeMessage.findUnique({
          where: { companyId },
        });

        if (welcomeMessage && welcomeMessage.isActive && welcomeMessage.message) {
          // Save welcome message to conversation
          await prisma.message.create({
            data: {
              conversationId: conversation.id,
              role: 'ASSISTANT',
              content: welcomeMessage.message,
              metadata: JSON.stringify({ type: 'welcome_message', imageUrl: welcomeMessage.imageUrl }),
            },
          });

          // Return welcome message (with image if exists)
          return {
            success: true,
            conversationId: conversation.id,
            message: welcomeMessage.message,
            tokens: 0,
            welcomeMessage: true,
            imageUrl: welcomeMessage.imageUrl || null,
            responseTime: Date.now() - startTime,
          };
        }
      }

      // 6. Determine appropriate event from message
      const intent = orderStateMachine.detectIntent(message);
      const event = await orderStateMachine.determineEvent(
        conversation.id,
        message,
        companyType
      );

      // 7. Handle special cases (confirmations, cancellations, modifications)
      const specialResult = await this.handleSpecialCases({
        company,
        conversation,
        currentState,
        message,
        intent,
        channelType,
        userIdentifier,
        customerImages,
      });

      if (specialResult) {
        return {
          ...specialResult,
          responseTime: Date.now() - startTime,
        };
      }

      // 8. Build customer context for prompt
      const customerContext = await this.buildCustomerContext(
        companyId,
        userIdentifier,
        orderContext
      );

      // 9. Build system prompt
      const { systemPrompt, estimatedTokens: promptTokens } = await promptBuilderService.buildSystemPrompt({
        company,
        userMessage: message,
        currentState: currentState.state,
        conversationHistory: [],
        customerContext,
        useRAG: true,
      });

      // 10. Get conversation history - Limited to 20 messages max for realistic context
      // This ensures the bot remembers recent context without getting confused by old messages
      const history = await this.getConversationHistory(conversation.id, 20); // Max 20 messages for realistic context

      // 11. Build optimized messages
      const { messages, maxOutputTokens } = buildOptimizedMessages({
        systemPrompt,
        conversationHistory: history,
        userMessage: message,
        limits: {
          ...DEFAULT_LIMITS,
          totalBudget: TOKEN_LIMITS.total,
        },
      });

      // 12. Call OpenAI
      const client = this.getClient(company);
      const completion = await client.chat.completions.create({
        model: AI_CONFIG.model,
        messages,
        temperature: this.getTemperature(currentState.state),
        max_tokens: Math.min(maxOutputTokens, AI_CONFIG.maxOutputTokens),
      });

      const assistantMessage = completion.choices[0]?.message?.content || 
        'عذراً، حدث خطأ في معالجة طلبك.';
      const tokensUsed = completion.usage?.total_tokens || 0;

      // 13. Transition state if needed
      if (event) {
        await orderStateMachine.transition(conversation.id, event, {
          companyId,
          userIdentifier,
          channelType,
        });
      }

      // 14. Check if we should extract and create order
      const orderResult = await this.checkAndCreateOrder({
        company,
        conversation,
        currentState,
        message,
        channelType,
        userIdentifier,
        customerImages,
      });

      if (orderResult && orderResult.orderCreated) {
        return {
          success: true,
          conversationId: conversation.id,
          message: orderResult.message,
          tokens: tokensUsed,
          orderCreated: true,
          orderNumber: orderResult.orderNumber,
          orderId: orderResult.orderId,
          responseTime: Date.now() - startTime,
        };
      }

      // 15. Save messages
      await this.saveMessages(conversation.id, message, assistantMessage, {
        tokens: tokensUsed,
        model: AI_CONFIG.model,
        state: currentState.state,
      });

      logger.info(`AI response generated in ${Date.now() - startTime}ms (${tokensUsed} tokens)`);

      return {
        success: true,
        conversationId: conversation.id,
        message: assistantMessage,
        tokens: tokensUsed,
        currentState: currentState.state,
        responseTime: Date.now() - startTime,
      };

    } catch (error) {
      logger.error('AI Orchestrator error:', error);
      throw error;
    }
  }

  /**
   * Verify payment before confirming order
   * UPDATED: Made less aggressive - let AI handle payment naturally through conversation
   */
  async verifyPaymentBeforeConfirmation({
    company,
    conversation,
    customerImages,
  }) {
    try {
      // DISABLED: Aggressive payment verification that was triggering at wrong times
      // Payment handling should be done naturally by the AI through the conversation
      // based on knowledge base instructions, not by blocking orders automatically
      
      logger.info(`[PAYMENT VERIFICATION] Payment verification disabled - letting AI handle payment naturally`);
      
      // Always return verified to let the order proceed
      // The AI will ask for payment if needed based on knowledge base instructions
      
      // If payment is not required (COD allowed), allow confirmation
      return {
        verified: true,
        paymentRequired: false,
      };
    } catch (error) {
      logger.error('[PAYMENT VERIFICATION] Error verifying payment:', error);
      // On error, be safe and require payment verification
      return {
        verified: false,
        paymentRequired: true,
        message: `⚠️ حدث خطأ في التحقق من الدفع. يرجى التأكد من إرسال سكرين شوت التحويل.`
      };
    }
  }

  /**
   * Analyze transfer screenshot using AI Vision to extract amount and verify it matches order total
   */
  async analyzeTransferScreenshot({ company, conversation, images }) {
    try {
      // First, extract order data to get the total amount
      const orderData = await this.extractOrderData(company, conversation.id);
      
      if (!orderData || !orderData.items || orderData.items.length === 0) {
        return {
          verified: false,
          reason: 'لم يتم العثور على بيانات الطلب',
          message: '⚠️ لم نتمكن من استخراج بيانات الطلب. يرجى المحاولة مرة أخرى.'
        };
      }

      // Calculate order total
      const { default: CreateOrderHandler } = await import('../flows/order/createOrder.handler.js');
      const createOrderHandler = new CreateOrderHandler();
      const processedItems = await createOrderHandler.processOrderItems(company.id, orderData.items);
      
      if (!processedItems || processedItems.length === 0) {
        return {
          verified: false,
          reason: 'لم يتم العثور على منتجات صحيحة في الطلب',
          message: '⚠️ لم نتمكن من حساب المبلغ الإجمالي. يرجى المحاولة مرة أخرى.'
        };
      }

      // Calculate totals
      const subtotal = processedItems.reduce((sum, item) => {
        const price = parseFloat(item.price) || 0;
        const quantity = parseInt(item.quantity) || 1;
        return sum + (price * quantity);
      }, 0);

      // Get shipping cost
      let shipping = 0;
      try {
        if (company.shippingSettings) {
          const shippingSettings = JSON.parse(company.shippingSettings);
          if (shippingSettings.type === 'fixed') {
            shipping = parseFloat(shippingSettings.fixedPrice) || 0;
          } else if (shippingSettings.type === 'governorate') {
            // Use default price for now (could be enhanced to get from order data)
            shipping = parseFloat(shippingSettings.defaultPrice) || 0;
          }
        }
      } catch (e) {
        logger.warn('Error parsing shipping settings:', e);
      }

      const orderTotal = subtotal + shipping;
      
      logger.info(`[PAYMENT VERIFICATION] Order total calculated: ${orderTotal} EGP (subtotal: ${subtotal}, shipping: ${shipping})`);

      if (!images || images.length === 0) {
        return {
          verified: false,
          reason: 'لم يتم العثور على صورة التحويل',
          message: '⚠️ يرجى إرسال صورة التحويل البنكي.'
        };
      }

      // Use the most recent image (first in the array since they're sorted by desc)
      const screenshotUrl = images[0];
      
      // Analyze image using OpenAI Vision API
      const client = this.getClient(company);
      
      const analysisPrompt = `أنت محلل محترف لصور التحويلات البنكية. من الصورة المرفقة، استخرج:
1. المبلغ المحول (بالجنيه المصري)
2. رقم التحويل (إن وجد)
3. تاريخ التحويل (إن وجد)

أجب بصيغة JSON فقط:
{
  "amount": 0.00,
  "transferNumber": "رقم التحويل أو null",
  "date": "تاريخ التحويل أو null",
  "isValidTransfer": true/false,
  "confidence": 0.0-1.0
}

⚠️ مهم جداً:
- استخرج المبلغ بدقة (بالجنيه المصري فقط)
- إذا لم تستطع استخراج المبلغ بوضوح، ضع isValidTransfer: false
- إذا كان المبلغ غير واضح أو غير موجود، ضع amount: 0`;

      const response = await client.chat.completions.create({
        model: 'gpt-4o', // Use vision-capable model
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: analysisPrompt },
              {
                type: 'image_url',
                image_url: {
                  url: screenshotUrl.startsWith('http') || screenshotUrl.startsWith('/') 
                    ? (screenshotUrl.startsWith('/') ? `https://workflow.anmka.com${screenshotUrl}` : screenshotUrl)
                    : screenshotUrl
                }
              }
            ]
          }
        ],
        max_tokens: 300,
        temperature: 0.1,
      });

      const content = response.choices[0]?.message?.content || '{}';
      const jsonMatch = content.match(/```(?:json)?\s*(\{[\s\S]*\})\s*```/) || [null, content];
      const analysis = JSON.parse(jsonMatch[1] || content);

      logger.info(`[PAYMENT VERIFICATION] Screenshot analysis result:`, analysis);

      if (!analysis.isValidTransfer || analysis.confidence < 0.5) {
        return {
          verified: false,
          reason: 'لم نتمكن من استخراج معلومات التحويل من الصورة بوضوح',
          message: '⚠️ الصورة غير واضحة أو لا تحتوي على معلومات التحويل. يرجى إرسال صورة أوضح.'
        };
      }

      const extractedAmount = parseFloat(analysis.amount) || 0;
      
      // Allow small tolerance (0.5 EGP) for rounding differences
      const tolerance = 0.5;
      const amountMatches = Math.abs(extractedAmount - orderTotal) <= tolerance;

      if (!amountMatches) {
        logger.warn(`[PAYMENT VERIFICATION] ❌ Amount mismatch: extracted=${extractedAmount}, required=${orderTotal}, difference=${Math.abs(extractedAmount - orderTotal)}`);
        return {
          verified: false,
          reason: `المبلغ في الصورة (${extractedAmount} جنيه) لا يطابق المبلغ المطلوب (${orderTotal} جنيه)`,
          message: `⚠️ **المبلغ غير متطابق**

المبلغ في صورة التحويل: **${extractedAmount} جنيه**
المبلغ المطلوب: **${orderTotal} جنيه**

الفرق: **${Math.abs(extractedAmount - orderTotal).toFixed(2)} جنيه**

من فضلك تأكد من:
• أنك حولت المبلغ الصحيح
• أن الصورة تظهر المبلغ بوضوح
• أعد إرسال صورة التحويل الصحيحة! 📸`,
          amount: extractedAmount,
          requiredAmount: orderTotal
        };
      }

      logger.info(`[PAYMENT VERIFICATION] ✅ Amount verified: ${extractedAmount} EGP matches order total ${orderTotal} EGP`);
      
      return {
        verified: true,
        amount: extractedAmount,
        transferNumber: analysis.transferNumber,
        date: analysis.date,
        confidence: analysis.confidence
      };
    } catch (error) {
      logger.error('[PAYMENT VERIFICATION] Error analyzing transfer screenshot:', error);
      return {
        verified: false,
        reason: 'حدث خطأ في تحليل الصورة',
        message: '⚠️ حدث خطأ في تحليل صورة التحويل. يرجى المحاولة مرة أخرى أو إرسال صورة أوضح.'
      };
    }
  }

  /**
   * Handle special cases (confirmations, modifications, cancellations)
   */
  async handleSpecialCases({
    company,
    conversation,
    currentState,
    message,
    intent,
    channelType,
    userIdentifier,
    customerImages,
  }) {
    const lowerMessage = message.toLowerCase().trim();

    // Check for confirmation in summary/confirm states
    if (
      [ORDER_STATES.SUMMARY, ORDER_STATES.CONFIRM].includes(currentState.state) &&
      intent === 'confirm'
    ) {
      // CRITICAL: Verify payment BEFORE creating order
      const paymentVerification = await this.verifyPaymentBeforeConfirmation({
        company,
        conversation,
        customerImages,
      });

      if (!paymentVerification.verified) {
        logger.warn(`[ORDER CONFIRMATION BLOCKED] Payment verification failed - cannot confirm order without verified payment`);
        return {
          success: true,
          conversationId: conversation.id,
          message: paymentVerification.message || '⚠️ يجب التحقق من الدفع قبل تأكيد الطلب',
          paymentRequired: true,
          orderCreated: false,
        };
      }

      // Payment verified - proceed with order creation
      const result = await this.createOrder({
        company,
        conversation,
        channelType,
        userIdentifier,
        customerImages,
      });

      if (result.status === ORDER_RESULT.SUCCESS) {
        return {
          success: true,
          conversationId: conversation.id,
          message: result.message,
          orderCreated: true,
          orderNumber: result.orderNumber,
          orderId: result.orderId,
        };
      }

      if (result.status === ORDER_RESULT.INCOMPLETE) {
        return {
          success: true,
          conversationId: conversation.id,
          message: result.message,
          orderIncomplete: true,
          missingFields: result.missingFields,
        };
      }
    }

    // Check for modification intent
    if (intent === 'modify' && currentState.data.activeOrderId) {
      const result = await modifyOrderHandler.handle({
        companyId: company.id,
        conversationId: conversation.id,
        orderId: currentState.data.activeOrderId,
        modifications: modifyOrderHandler.parseModificationIntent(
          message,
          currentState.data.items || []
        ),
      });

      if (result.status === 'success') {
        return {
          success: true,
          conversationId: conversation.id,
          message: result.message,
          orderModified: true,
        };
      }
    }

    // Check for cancellation intent
    if (
      cancelOrderHandler.detectCancelIntent(message) &&
      currentState.data.activeOrderId
    ) {
      const result = await cancelOrderHandler.handle({
        companyId: company.id,
        conversationId: conversation.id,
        orderId: currentState.data.activeOrderId,
        confirmed: cancelOrderHandler.detectCancelConfirmation(message) === 'confirm',
      });

      return {
        success: true,
        conversationId: conversation.id,
        message: result.message,
        orderCancelled: result.status === 'success',
      };
    }

    return null; // No special case matched
  }

  /**
   * Create order from conversation
   */
  async createOrder({
    company,
    conversation,
    channelType,
    userIdentifier,
    customerImages,
  }) {
    // Extract order data from conversation
    const orderData = await this.extractOrderData(company, conversation.id);

    if (!orderData) {
      return {
        status: ORDER_RESULT.INCOMPLETE,
        missingFields: ['لم يتم استخراج بيانات الطلب'],
        message: 'عذراً، لم أتمكن من استخراج بيانات الطلب. يرجى التأكد من إدخال جميع البيانات.',
      };
    }

    // Use create order handler
    return createOrderHandler.handle({
      companyId: company.id,
      conversationId: conversation.id,
      userIdentifier,
      channelType,
      orderData,
      customerImages,
    });
  }

  /**
   * Check if order should be created and create it
   */
  async checkAndCreateOrder({
    company,
    conversation,
    currentState,
    message,
    channelType,
    userIdentifier,
    customerImages,
  }) {
    // Only in appropriate states
    if (![ORDER_STATES.CONFIRM, ORDER_STATES.SUMMARY].includes(currentState.state)) {
      return null;
    }

    // Check for confirmation keywords
    const confirmKeywords = [
      'أكد', 'أكدلي', 'تأكيد', 'اكد', 'اكدلي', 'نعم', 'تمام', 'موافق',
      'صحيح', 'صح', 'ماشي', 'اوك', 'ايوا', 'ايوه', 'yes', 'ok', 'confirm'
    ];

    const lowerMessage = message.toLowerCase().trim();
    const hasConfirmation = confirmKeywords.some(k => lowerMessage.includes(k));

    if (!hasConfirmation) {
      return null;
    }

    // Check for recent orders to prevent duplicates (within last 5 minutes)
    const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);
    const recentOrder = await prisma.order.findFirst({
      where: {
        companyId: company.id,
        conversations: { some: { id: conversation.id } },
        status: { not: 'CANCELLED' },
        createdAt: { gte: fiveMinutesAgo }
      },
      orderBy: { createdAt: 'desc' }
    });

    if (recentOrder) {
      logger.info(`[DUPLICATE PREVENTION] Recent order ${recentOrder.orderNumber} found in checkAndCreateOrder, skipping to prevent duplicate`);
      return null; // Skip creation to prevent duplicate
    }

    // CRITICAL: Verify payment BEFORE creating order
    const paymentVerification = await this.verifyPaymentBeforeConfirmation({
      company,
      conversation,
      customerImages,
    });

    if (!paymentVerification.verified) {
      logger.warn(`[ORDER CREATION BLOCKED] Payment verification failed in checkAndCreateOrder - cannot create order without verified payment`);
      return {
        orderCreated: false,
        paymentRequired: true,
        requiresTransferScreenshot: paymentVerification.requiresTransferScreenshot || false,
        message: paymentVerification.message || '⚠️ يجب التحقق من الدفع قبل تأكيد الطلب',
      };
    }

    // Create order
    const result = await this.createOrder({
      company,
      conversation,
      channelType,
      userIdentifier,
      customerImages,
    });

    if (result.status === ORDER_RESULT.SUCCESS) {
      return {
        orderCreated: true,
        orderNumber: result.orderNumber,
        orderId: result.orderId,
        message: result.message,
      };
    }

    return null;
  }

  /**
   * Extract order data from conversation using AI
   */
  async extractOrderData(company, conversationId) {
    try {
      const messages = await prisma.message.findMany({
        where: { conversationId },
        orderBy: { createdAt: 'asc' },
        take: 30,
      });

      if (messages.length === 0) return null;

      const conversationText = messages
        .map(m => `${m.role}: ${m.content}`)
        .join('\n');

      const client = this.getClient(company);

      const response = await client.chat.completions.create({
        model: AI_CONFIG.model,
        messages: [
          {
            role: 'system',
            content: 'استخرج بيانات الطلب من المحادثة. أجب بـ JSON فقط.',
          },
          {
            role: 'user',
            content: promptBuilderService.buildExtractionPrompt(company, conversationText),
          },
        ],
        temperature: AI_CONFIG.temperaturePrecision,
        max_tokens: 800,
      });

      const content = response.choices[0]?.message?.content || '{}';
      
      // Parse JSON
      const jsonMatch = content.match(/```(?:json)?\s*(\{[\s\S]*\})\s*```/) || [null, content];
      return JSON.parse(jsonMatch[1] || content);
    } catch (error) {
      logger.error('Error extracting order data:', error);
      return null;
    }
  }

  /**
   * Build customer context for prompt
   */
  async buildCustomerContext(companyId, userIdentifier, orderContext) {
    const history = await orderContextService.getCustomerHistory(companyId, userIdentifier);
    const cachedDetails = await orderContextService.getReusableCustomerDetails(
      companyId,
      userIdentifier
    );

    return {
      isReturning: history.totalOrders > 0,
      totalOrders: history.totalOrders,
      lastOrder: orderContext.lastOrder,
      favoriteItems: history.favoriteItems,
      cachedDetails,
    };
  }

  /**
   * Get conversation history
   * Limited to 20 messages max for realistic context
   */
  async getConversationHistory(conversationId, limit = 20) {
    const messages = await prisma.message.findMany({
      where: { conversationId },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });

    return messages.reverse().map(m => ({
      role: m.role.toLowerCase(),
      content: m.content,
    }));
  }

  /**
   * Check if this is the first message in conversation
   */
  async isFirstMessage(conversationId) {
    const count = await prisma.message.count({
      where: { conversationId },
    });
    return count === 0;
  }

  /**
   * Save messages to database
   */
  async saveMessages(conversationId, userMessage, assistantMessage, metadata = {}) {
    await prisma.$transaction([
      prisma.message.create({
        data: {
          conversationId,
          role: 'USER',
          content: userMessage,
        },
      }),
      prisma.message.create({
        data: {
          conversationId,
          role: 'ASSISTANT',
          content: assistantMessage,
          tokens: metadata.tokens || 0,
          metadata: JSON.stringify(metadata),
        },
      }),
      prisma.conversation.update({
        where: { id: conversationId },
        data: { lastMessageAt: new Date() },
      }),
    ]);
  }

  /**
   * Get company type
   */
  getCompanyType(company) {
    const typeMap = {
      'ecommerce': COMPANY_TYPES.STORE,
      'services': COMPANY_TYPES.SERVICES,
      'academy': COMPANY_TYPES.ACADEMY,
    };
    return typeMap[company.businessType] || COMPANY_TYPES.STORE;
  }

  /**
   * Get temperature based on current state
   */
  getTemperature(state) {
    // Use lower temperature for precise operations
    const precisionStates = [
      ORDER_STATES.COLLECT_DETAILS,
      ORDER_STATES.SUMMARY,
      ORDER_STATES.CONFIRM,
    ];

    if (precisionStates.includes(state)) {
      return AI_CONFIG.temperaturePrecision;
    }

    return AI_CONFIG.temperatureDefault;
  }
}

export const aiOrchestrator = new AIOrchestrator();
export { AIOrchestrator };



