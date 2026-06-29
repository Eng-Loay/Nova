/**
 * ===========================================
 * Order Context Service
 * ===========================================
 * Detects "new order" vs "continuing/modifying" existing order
 * Manages order context across conversations
 */

import { prisma } from '../../config/database.js';
import { logger } from '../../config/logger.js';

// Configuration
const ACTIVE_ORDER_LOOKBACK_HOURS = 48; // Consider orders from last 48h as active
const NEW_ORDER_INDICATORS = [
  'طلب جديد', 'أوردر جديد', 'اوردر جديد', 'عايز اطلب تاني',
  'طلب تاني', 'اوردر تاني', 'منتج تاني', 'حاجة تانية',
  'new order', 'another order', 'want to order again'
];
const MODIFY_INDICATORS = [
  'عدل الطلب', 'تعديل', 'غير الكمية', 'غير العنوان',
  'اضيف', 'شيل', 'modify', 'change', 'update my order'
];
const INQUIRY_INDICATORS = [
  'فين الطلب', 'اخر طلب', 'حالة الطلب', 'طلبي السابق',
  'order status', 'where is my order', 'track order'
];

class OrderContextService {
  /**
   * Determine if this is a new order request or continuation
   * @returns {Object} { isNewOrder, existingOrder, shouldAsk, context }
   */
  async analyzeOrderContext(companyId, userIdentifier, message, channelType) {
    const lowerMessage = message.toLowerCase().trim();

    // Check explicit indicators
    const hasNewOrderIndicator = NEW_ORDER_INDICATORS.some(ind => 
      lowerMessage.includes(ind.toLowerCase())
    );
    const hasModifyIndicator = MODIFY_INDICATORS.some(ind => 
      lowerMessage.includes(ind.toLowerCase())
    );
    const hasInquiryIndicator = INQUIRY_INDICATORS.some(ind => 
      lowerMessage.includes(ind.toLowerCase())
    );

    // Find recent active orders
    const cutoffDate = new Date(Date.now() - ACTIVE_ORDER_LOOKBACK_HOURS * 60 * 60 * 1000);
    
    const recentOrders = await prisma.order.findMany({
      where: {
        companyId,
        userIdentifier,
        status: { not: 'CANCELLED' },
        createdAt: { gte: cutoffDate }
      },
      orderBy: { createdAt: 'desc' },
      take: 5
    });

    const lastOrder = recentOrders[0] || null;
    const hasRecentOrders = recentOrders.length > 0;

    // Find pending/incomplete orders (not confirmed)
    const pendingOrders = await prisma.order.findMany({
      where: {
        companyId,
        userIdentifier,
        status: 'PENDING',
        confirmedAt: null,
        createdAt: { gte: cutoffDate }
      },
      orderBy: { createdAt: 'desc' },
      take: 1
    });

    const pendingOrder = pendingOrders[0] || null;

    // Decision logic
    let result = {
      isNewOrder: true,
      existingOrder: null,
      pendingOrder: null,
      shouldAsk: false,
      context: 'new',
      lastOrder: lastOrder,
      recentOrdersCount: recentOrders.length
    };

    // Explicit new order request
    if (hasNewOrderIndicator) {
      result.isNewOrder = true;
      result.context = 'explicit_new';
      result.shouldAsk = false;
      logger.info(`Explicit new order request from ${userIdentifier}`);
      return result;
    }

    // Explicit modify request
    if (hasModifyIndicator && lastOrder) {
      result.isNewOrder = false;
      result.existingOrder = lastOrder;
      result.context = 'modify';
      result.shouldAsk = false;
      logger.info(`Modify request for order ${lastOrder.orderNumber} from ${userIdentifier}`);
      return result;
    }

    // Inquiry about order
    if (hasInquiryIndicator && lastOrder) {
      result.isNewOrder = false;
      result.existingOrder = lastOrder;
      result.context = 'inquiry';
      result.shouldAsk = false;
      logger.info(`Order inquiry from ${userIdentifier}`);
      return result;
    }

    // Has pending incomplete order - should ask
    if (pendingOrder) {
      result.isNewOrder = false;
      result.pendingOrder = pendingOrder;
      result.existingOrder = pendingOrder;
      result.context = 'pending_incomplete';
      result.shouldAsk = true;
      logger.info(`User ${userIdentifier} has pending incomplete order ${pendingOrder.orderNumber}`);
      return result;
    }

    // Has recent completed order - ask if new or follow-up
    if (hasRecentOrders && lastOrder && this.isRecentEnough(lastOrder.createdAt)) {
      result.shouldAsk = true;
      result.existingOrder = lastOrder;
      result.context = 'recent_order_exists';
      logger.info(`User ${userIdentifier} has recent order ${lastOrder.orderNumber}, should ask intent`);
      return result;
    }

    // No recent orders - treat as new
    result.isNewOrder = true;
    result.context = 'no_recent_orders';
    logger.info(`No recent orders for ${userIdentifier}, treating as new order`);
    return result;
  }

  /**
   * Check if order is recent enough to prompt user
   */
  isRecentEnough(orderDate) {
    const hoursSinceOrder = (Date.now() - new Date(orderDate).getTime()) / (1000 * 60 * 60);
    return hoursSinceOrder < 24; // Within last 24 hours
  }

  /**
   * Get returning customer welcome message
   */
  getReturningCustomerMessage(lastOrder, language = 'ar') {
    const orderNumber = lastOrder.orderNumber;
    const items = JSON.parse(lastOrder.items || '[]');
    const itemNames = items.map(i => i.name).slice(0, 2).join('، ');

    if (language === 'ar') {
      return `أهلاً بيك تاني! 👋 شفت إنك عملت طلب قبل كده (${orderNumber})${itemNames ? ` - ${itemNames}` : ''}.

هل تحب:
1️⃣ تعمل **طلب جديد**
2️⃣ تعدل على **الطلب السابق** أو تستفسر عنه

اختار رقم 1 أو 2، أو قولي اللي محتاجه وأنا هساعدك! 😊`;
    }

    return `Welcome back! 👋 I see you had a previous order (${orderNumber})${itemNames ? ` - ${itemNames}` : ''}.

Would you like to:
1️⃣ Place a **new order**
2️⃣ **Modify** or inquire about your previous order

Choose 1 or 2, or tell me what you need!`;
  }

  /**
   * Get pending order prompt
   */
  getPendingOrderMessage(pendingOrder, language = 'ar') {
    const orderNumber = pendingOrder.orderNumber;
    const items = JSON.parse(pendingOrder.items || '[]');
    const itemNames = items.map(i => i.name).slice(0, 3).join('، ');

    if (language === 'ar') {
      return `🛒 لديك طلب سابق لم يكتمل (${orderNumber})${itemNames ? `:\n${itemNames}` : ''}

هل تريد:
1️⃣ **متابعة** الطلب السابق
2️⃣ بدء **طلب جديد**

اكتب "متابعة" أو "جديد"`;
    }

    return `🛒 You have an incomplete order (${orderNumber})${itemNames ? `:\n${itemNames}` : ''}

Would you like to:
1️⃣ **Continue** previous order
2️⃣ Start a **new order**

Type "continue" or "new"`;
  }

  /**
   * Parse user's choice from message
   */
  parseOrderChoice(message) {
    const lowerMessage = message.toLowerCase().trim();

    // New order patterns
    const newPatterns = ['جديد', 'طلب جديد', 'new', '2', '٢'];
    if (newPatterns.some(p => lowerMessage.includes(p))) {
      return 'new';
    }

    // Continue patterns
    const continuePatterns = ['متابعة', 'استكمال', 'اكمل', 'كمل', 'continue', 'resume', '1', '١'];
    if (continuePatterns.some(p => lowerMessage.includes(p))) {
      return 'continue';
    }

    // Modify patterns
    const modifyPatterns = ['تعديل', 'عدل', 'modify', 'change'];
    if (modifyPatterns.some(p => lowerMessage.includes(p))) {
      return 'modify';
    }

    return null;
  }

  /**
   * Get customer order history summary
   */
  async getCustomerHistory(companyId, userIdentifier, limit = 5) {
    const orders = await prisma.order.findMany({
      where: {
        companyId,
        userIdentifier,
        status: { not: 'CANCELLED' }
      },
      orderBy: { createdAt: 'desc' },
      take: limit
    });

    return {
      totalOrders: orders.length,
      lastOrder: orders[0] || null,
      completedOrders: orders.filter(o => o.status === 'DELIVERED').length,
      pendingOrders: orders.filter(o => o.status === 'PENDING').length,
      totalSpent: orders.reduce((sum, o) => sum + parseFloat(o.total || 0), 0),
      favoriteItems: this.extractFavoriteItems(orders),
    };
  }

  /**
   * Extract frequently ordered items
   */
  extractFavoriteItems(orders) {
    const itemCounts = {};
    
    for (const order of orders) {
      try {
        const items = JSON.parse(order.items || '[]');
        for (const item of items) {
          const name = item.name?.toLowerCase();
          if (name) {
            itemCounts[name] = (itemCounts[name] || 0) + (item.quantity || 1);
          }
        }
      } catch (e) {
        // Ignore parse errors
      }
    }

    return Object.entries(itemCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([name, count]) => ({ name, count }));
  }

  /**
   * Check if customer details should be reused
   */
  async getReusableCustomerDetails(companyId, userIdentifier) {
    // Check conversation state cache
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
        address: state.cachedCustomerAddress,
        source: 'state_cache'
      };
    }

    // Check last order
    const lastOrder = await prisma.order.findFirst({
      where: {
        companyId,
        userIdentifier,
        status: { not: 'CANCELLED' }
      },
      orderBy: { createdAt: 'desc' }
    });

    if (lastOrder) {
      return {
        name: lastOrder.customerName,
        phone: lastOrder.customerPhone,
        email: lastOrder.customerEmail,
        address: lastOrder.customerAddress,
        source: 'last_order'
      };
    }

    return null;
  }

  /**
   * Build context summary for AI
   */
  async buildContextSummary(companyId, userIdentifier) {
    const history = await this.getCustomerHistory(companyId, userIdentifier);
    const details = await this.getReusableCustomerDetails(companyId, userIdentifier);

    let summary = '';

    if (history.totalOrders > 0) {
      summary += `عميل سابق - ${history.totalOrders} طلب${history.totalOrders > 1 ? 'ات' : ''} سابقة. `;
      
      if (history.favoriteItems.length > 0) {
        summary += `المنتجات المفضلة: ${history.favoriteItems.map(i => i.name).join('، ')}. `;
      }
    } else {
      summary += 'عميل جديد. ';
    }

    if (details) {
      summary += 'البيانات متوفرة من الطلبات السابقة. ';
    }

    return summary;
  }
}

export const orderContextService = new OrderContextService();
export { OrderContextService };



