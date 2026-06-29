/**
 * ===========================================
 * Conversation State Manager Service
 * ===========================================
 * Handles robust conversation state tracking for order flows:
 * - Order status tracking (NONE, COLLECTING, PENDING_CONFIRMATION, CONFIRMED, COMPLETED)
 * - Customer details caching across orders
 * - Image storage for orders
 * - Incomplete order detection
 * - Cross-platform session consistency
 */

import { prisma } from '../config/database.js';
import { logger } from '../config/logger.js';

// Order status enum
export const ORDER_FLOW_STATUS = {
  NONE: 'NONE',                          // No active order
  COLLECTING: 'COLLECTING',              // Collecting order details
  PENDING_CONFIRMATION: 'PENDING_CONFIRMATION', // Waiting for customer confirmation
  CONFIRMED: 'CONFIRMED',                // Customer confirmed
  COMPLETED: 'COMPLETED'                 // Order created in database
};

class ConversationStateManager {
  constructor() {
    this.stateCache = new Map(); // In-memory cache for performance
    this.cacheTTL = 30 * 60 * 1000; // 30 minutes cache TTL
  }

  /**
   * Get or create conversation state
   */
  async getOrCreateState(companyId, conversationId, userIdentifier, channelType) {
    try {
      // Check cache first
      const cacheKey = `${companyId}:${userIdentifier}:${channelType}`;
      const cached = this.stateCache.get(cacheKey);
      if (cached && (Date.now() - cached.timestamp) < this.cacheTTL) {
        return cached.state;
      }

      // Find or create state in database
      let state = await prisma.conversationState.findFirst({
        where: {
          companyId,
          userIdentifier,
          channelType
        }
      });

      if (!state) {
        // Create new state
        state = await prisma.conversationState.create({
          data: {
            conversationId,
            companyId,
            userIdentifier,
            channelType,
            orderStatus: ORDER_FLOW_STATUS.NONE,
            orderItems: JSON.stringify([]),
            orderImages: JSON.stringify([]),
            pendingConfirmation: false
          }
        });
        logger.info(`Created new conversation state for user ${userIdentifier} on ${channelType}`);
      } else if (state.conversationId !== conversationId) {
        // Update conversation ID if changed (new conversation session)
        state = await prisma.conversationState.update({
          where: { id: state.id },
          data: { conversationId }
        });
      }

      // Update cache
      this.stateCache.set(cacheKey, {
        state,
        timestamp: Date.now()
      });

      return state;
    } catch (error) {
      logger.error('Error getting/creating conversation state:', error);
      throw error;
    }
  }

  /**
   * Update conversation state
   */
  async updateState(stateId, updates) {
    try {
      const state = await prisma.conversationState.update({
        where: { id: stateId },
        data: {
          ...updates,
          lastInteraction: new Date(),
          updatedAt: new Date()
        }
      });

      // Invalidate cache
      this.invalidateCache(state.companyId, state.userIdentifier, state.channelType);

      return state;
    } catch (error) {
      logger.error('Error updating conversation state:', error);
      throw error;
    }
  }

  /**
   * Check if user has an active incomplete order
   */
  async hasIncompleteOrder(companyId, userIdentifier, channelType) {
    try {
      const state = await prisma.conversationState.findFirst({
        where: {
          companyId,
          userIdentifier,
          channelType,
          orderStatus: {
            in: [ORDER_FLOW_STATUS.COLLECTING, ORDER_FLOW_STATUS.PENDING_CONFIRMATION]
          }
        }
      });

      if (state) {
        // Also check if there's an active order in database
        const activeOrder = await prisma.order.findFirst({
          where: {
            companyId,
            userIdentifier,
            status: 'PENDING',
            confirmedAt: null
          },
          orderBy: { createdAt: 'desc' }
        });

        return {
          hasIncomplete: true,
          state,
          activeOrder
        };
      }

      return { hasIncomplete: false };
    } catch (error) {
      logger.error('Error checking incomplete order:', error);
      return { hasIncomplete: false };
    }
  }

  /**
   * Add image to current order collection
   */
  async addImageToOrder(stateId, imageUrl, imageType = 'product') {
    try {
      const state = await prisma.conversationState.findUnique({
        where: { id: stateId }
      });

      if (!state) {
        throw new Error('State not found');
      }

      let images = [];
      try {
        images = JSON.parse(state.orderImages || '[]');
      } catch (e) {
        images = [];
      }

      images.push({
        url: imageUrl,
        type: imageType,
        addedAt: new Date().toISOString()
      });

      const updatedState = await this.updateState(stateId, {
        orderImages: JSON.stringify(images)
      });

      logger.info(`Added image to order state ${stateId}, total images: ${images.length}`);
      return updatedState;
    } catch (error) {
      logger.error('Error adding image to order:', error);
      throw error;
    }
  }

  /**
   * Add item to current order
   */
  async addItemToOrder(stateId, item) {
    try {
      const state = await prisma.conversationState.findUnique({
        where: { id: stateId }
      });

      if (!state) {
        throw new Error('State not found');
      }

      let items = [];
      try {
        items = JSON.parse(state.orderItems || '[]');
      } catch (e) {
        items = [];
      }

      items.push({
        ...item,
        addedAt: new Date().toISOString()
      });

      const updatedState = await this.updateState(stateId, {
        orderItems: JSON.stringify(items),
        orderStatus: ORDER_FLOW_STATUS.COLLECTING
      });

      logger.info(`Added item to order state ${stateId}, total items: ${items.length}`);
      return updatedState;
    } catch (error) {
      logger.error('Error adding item to order:', error);
      throw error;
    }
  }

  /**
   * Update cached customer details
   */
  async updateCustomerDetails(stateId, details) {
    try {
      const updateData = {};
      
      if (details.name) updateData.cachedCustomerName = details.name;
      if (details.phone) updateData.cachedCustomerPhone = details.phone;
      if (details.email) updateData.cachedCustomerEmail = details.email;
      if (details.address) updateData.cachedCustomerAddress = details.address;

      const updatedState = await this.updateState(stateId, updateData);
      logger.info(`Updated customer details for state ${stateId}`);
      return updatedState;
    } catch (error) {
      logger.error('Error updating customer details:', error);
      throw error;
    }
  }

  /**
   * Get cached customer details for a user (for reuse across orders)
   */
  async getCachedCustomerDetails(companyId, userIdentifier) {
    try {
      const state = await prisma.conversationState.findFirst({
        where: {
          companyId,
          userIdentifier,
          OR: [
            { cachedCustomerName: { not: null } },
            { cachedCustomerPhone: { not: null } },
            { cachedCustomerAddress: { not: null } }
          ]
        },
        orderBy: { updatedAt: 'desc' }
      });

      if (state) {
        return {
          name: state.cachedCustomerName,
          phone: state.cachedCustomerPhone,
          email: state.cachedCustomerEmail,
          address: state.cachedCustomerAddress
        };
      }

      return null;
    } catch (error) {
      logger.error('Error getting cached customer details:', error);
      return null;
    }
  }

  /**
   * Set order to pending confirmation status
   */
  async setPendingConfirmation(stateId, orderSummary = null) {
    try {
      const updatedState = await this.updateState(stateId, {
        orderStatus: ORDER_FLOW_STATUS.PENDING_CONFIRMATION,
        pendingConfirmation: true,
        lastMessageContent: orderSummary ? JSON.stringify(orderSummary) : null
      });
      
      logger.info(`Set state ${stateId} to pending confirmation`);
      return updatedState;
    } catch (error) {
      logger.error('Error setting pending confirmation:', error);
      throw error;
    }
  }

  /**
   * Mark order as confirmed (customer explicitly confirmed)
   */
  async confirmOrder(stateId) {
    try {
      const updatedState = await this.updateState(stateId, {
        orderStatus: ORDER_FLOW_STATUS.CONFIRMED,
        pendingConfirmation: false
      });
      
      logger.info(`Order confirmed for state ${stateId}`);
      return updatedState;
    } catch (error) {
      logger.error('Error confirming order:', error);
      throw error;
    }
  }

  /**
   * Complete order (after database record created)
   */
  async completeOrder(stateId, orderId) {
    try {
      const state = await prisma.conversationState.findUnique({
        where: { id: stateId }
      });

      if (!state) {
        throw new Error('State not found');
      }

      // Preserve customer details for future orders
      const updatedState = await this.updateState(stateId, {
        orderStatus: ORDER_FLOW_STATUS.COMPLETED,
        pendingConfirmation: false,
        activeOrderId: orderId,
        // Clear order items/images but keep customer details
        orderItems: JSON.stringify([]),
        orderImages: JSON.stringify([])
      });

      logger.info(`Order completed for state ${stateId}, orderId: ${orderId}`);
      return updatedState;
    } catch (error) {
      logger.error('Error completing order:', error);
      throw error;
    }
  }

  /**
   * Start a new order (after completing previous one)
   */
  async startNewOrder(stateId) {
    try {
      const state = await prisma.conversationState.findUnique({
        where: { id: stateId }
      });

      if (!state) {
        throw new Error('State not found');
      }

      // Keep customer details, reset order-specific fields
      const updatedState = await this.updateState(stateId, {
        orderStatus: ORDER_FLOW_STATUS.COLLECTING,
        pendingConfirmation: false,
        activeOrderId: null,
        orderItems: JSON.stringify([]),
        orderImages: JSON.stringify([])
      });

      logger.info(`Started new order for state ${stateId}`);
      return updatedState;
    } catch (error) {
      logger.error('Error starting new order:', error);
      throw error;
    }
  }

  /**
   * Cancel/abandon current order collection
   */
  async cancelOrder(stateId) {
    try {
      const updatedState = await this.updateState(stateId, {
        orderStatus: ORDER_FLOW_STATUS.NONE,
        pendingConfirmation: false,
        activeOrderId: null,
        orderItems: JSON.stringify([]),
        orderImages: JSON.stringify([])
      });

      logger.info(`Order cancelled for state ${stateId}`);
      return updatedState;
    } catch (error) {
      logger.error('Error cancelling order:', error);
      throw error;
    }
  }

  /**
   * Get full order state with items and images parsed
   */
  async getFullState(stateId) {
    try {
      const state = await prisma.conversationState.findUnique({
        where: { id: stateId }
      });

      if (!state) {
        return null;
      }

      return {
        ...state,
        orderItems: this.safeJsonParse(state.orderItems, []),
        orderImages: this.safeJsonParse(state.orderImages, [])
      };
    } catch (error) {
      logger.error('Error getting full state:', error);
      return null;
    }
  }

  /**
   * Check if user is in an active order flow
   */
  isInOrderFlow(state) {
    return state && [
      ORDER_FLOW_STATUS.COLLECTING,
      ORDER_FLOW_STATUS.PENDING_CONFIRMATION,
      ORDER_FLOW_STATUS.CONFIRMED
    ].includes(state.orderStatus);
  }

  /**
   * Get message for incomplete order prompt
   */
  getIncompleteOrderMessage(language = 'ar') {
    const messages = {
      ar: `🛒 لديك طلب سابق لم يكتمل.\n\nهل تريد:\n1️⃣ متابعة الطلب السابق\n2️⃣ بدء طلب جديد\n\nاكتب "متابعة" أو "جديد"`,
      en: `🛒 You have a previous incomplete order.\n\nDo you want to:\n1️⃣ Continue previous order\n2️⃣ Start a new order\n\nType "continue" or "new"`
    };
    return messages[language] || messages.ar;
  }

  /**
   * Check if user wants to continue or start new order
   */
  detectOrderChoice(message) {
    const lowerMessage = message.toLowerCase().trim();
    
    // Continue patterns
    const continuePatterns = [
      'متابعة', 'استكمال', 'اكمل', 'كمل', 'continue', 'resume', '1'
    ];
    
    // New order patterns  
    const newPatterns = [
      'جديد', 'طلب جديد', 'new', 'start new', '2'
    ];
    
    if (continuePatterns.some(p => lowerMessage.includes(p))) {
      return 'continue';
    }
    
    if (newPatterns.some(p => lowerMessage.includes(p))) {
      return 'new';
    }
    
    return null;
  }

  /**
   * Invalidate cache
   */
  invalidateCache(companyId, userIdentifier, channelType) {
    const cacheKey = `${companyId}:${userIdentifier}:${channelType}`;
    this.stateCache.delete(cacheKey);
  }

  /**
   * Clear all cache
   */
  clearCache() {
    this.stateCache.clear();
  }

  /**
   * Safe JSON parse
   */
  safeJsonParse(str, defaultValue) {
    if (!str) return defaultValue;
    try {
      return JSON.parse(str);
    } catch (e) {
      return defaultValue;
    }
  }

  /**
   * Get all images from conversation for order
   * Collects ALL images from messages (user messages with images)
   */
  async getAllConversationImages(conversationId) {
    try {
      const messages = await prisma.message.findMany({
        where: {
          conversationId,
          role: 'USER'
        },
        orderBy: { createdAt: 'asc' }
      });

      const images = [];
      const seenUrls = new Set(); // Avoid duplicates
      
      for (const msg of messages) {
        if (msg.metadata) {
          try {
            const metadata = JSON.parse(msg.metadata);
            
            // Check all possible image URL fields
            const possibleImageFields = [
              metadata.imageUrl,
              metadata.image_url,
              metadata.image,
              metadata.mediaInfo?.url,
              metadata.mediaInfo?.imageUrl,
              metadata.mediaInfo?.image,
              metadata.attachmentUrl,
              metadata.attachment?.url,
            ];
            
            // Add single image URLs
            possibleImageFields.forEach(url => {
              if (url && typeof url === 'string' && !seenUrls.has(url)) {
                if (url.startsWith('data:image') || url.startsWith('http') || url.startsWith('/')) {
                  seenUrls.add(url);
                  images.push({
                    url: url,
                    timestamp: msg.createdAt,
                    messageId: msg.id
                  });
                }
              }
            });
            
            // Check for multiple images in mediaInfo.images array
            if (metadata.mediaInfo?.images && Array.isArray(metadata.mediaInfo.images)) {
              metadata.mediaInfo.images.forEach(img => {
                const imgUrl = typeof img === 'string' ? img : img.url;
                if (imgUrl && !seenUrls.has(imgUrl)) {
                  seenUrls.add(imgUrl);
                  images.push({
                    url: imgUrl,
                    timestamp: msg.createdAt,
                    messageId: msg.id
                  });
                }
              });
            }
            
            // Check for customer images array
            if (metadata.customerImages && Array.isArray(metadata.customerImages)) {
              metadata.customerImages.forEach(img => {
                const imgUrl = typeof img === 'string' ? img : img.url;
                if (imgUrl && !seenUrls.has(imgUrl)) {
                  seenUrls.add(imgUrl);
                  images.push({
                    url: imgUrl,
                    timestamp: msg.createdAt,
                    messageId: msg.id
                  });
                }
              });
            }
          } catch (e) {
            // Ignore parse errors
          }
        }
        
        // Also check message content for data URLs (base64 images)
        if (msg.content) {
          const dataUrlMatches = msg.content.match(/data:image\/[^;]+;base64,[^\s"']+/g);
          if (dataUrlMatches) {
            dataUrlMatches.forEach(dataUrl => {
              if (!seenUrls.has(dataUrl)) {
                seenUrls.add(dataUrl);
                images.push({
                  url: dataUrl,
                  timestamp: msg.createdAt,
                  messageId: msg.id
                });
              }
            });
          }
        }
      }

      logger.info(`Found ${images.length} unique images in conversation ${conversationId}`);
      return images;
    } catch (error) {
      logger.error('Error getting conversation images:', error);
      return [];
    }
  }

  /**
   * Get all images from order state + conversation messages
   * This ensures we collect every image sent during the order flow
   */
  async collectAllOrderImages(conversationId, stateId = null) {
    try {
      const allImages = [];
      const seenUrls = new Set();

      // Get images from conversation messages
      const conversationImages = await this.getAllConversationImages(conversationId);
      conversationImages.forEach(img => {
        if (img.url && !seenUrls.has(img.url)) {
          seenUrls.add(img.url);
          allImages.push(img);
        }
      });

      // Get images from conversation state if stateId provided
      if (stateId) {
        const state = await prisma.conversationState.findUnique({
          where: { id: stateId }
        });

        if (state?.orderImages) {
          try {
            const stateImages = JSON.parse(state.orderImages);
            if (Array.isArray(stateImages)) {
              stateImages.forEach(img => {
                const imgUrl = typeof img === 'string' ? img : img.url;
                if (imgUrl && !seenUrls.has(imgUrl)) {
                  seenUrls.add(imgUrl);
                  allImages.push({
                    url: imgUrl,
                    timestamp: img.addedAt || new Date(),
                    type: img.type || 'product'
                  });
                }
              });
            }
          } catch (e) {
            // Ignore parse errors
          }
        }
      }

      logger.info(`Collected ${allImages.length} total unique images for order`);
      return allImages;
    } catch (error) {
      logger.error('Error collecting all order images:', error);
      return [];
    }
  }
}

export const conversationStateManager = new ConversationStateManager();
export { ConversationStateManager };









