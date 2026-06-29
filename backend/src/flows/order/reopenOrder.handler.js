/**
 * ===========================================
 * Reopen Order Handler
 * ===========================================
 * Handles reopening/continuing incomplete orders
 * or starting follow-up on previous orders
 */

import { prisma } from '../../config/database.js';
import { logger } from '../../config/logger.js';
import { orderStateMachine, ORDER_EVENTS, ORDER_STATES } from '../orderStateMachine.js';
import { orderContextService } from './orderContext.service.js';

export const REOPEN_RESULT = {
  SUCCESS: 'success',
  NOT_FOUND: 'not_found',
  ALREADY_COMPLETE: 'already_complete',
  ERROR: 'error',
};

class ReopenOrderHandler {
  /**
   * Handle order reopening/continuation
   */
  async handle({
    companyId,
    conversationId,
    userIdentifier,
    channelType,
    orderId,
    orderNumber,
  }) {
    try {
      // Find order to reopen
      let order;
      
      if (orderId || orderNumber) {
        order = await this.findOrder(companyId, orderId, orderNumber);
      } else {
        // Find most recent incomplete order
        order = await this.findIncompleteOrder(companyId, userIdentifier, conversationId);
      }
      
      if (!order) {
        // No order to reopen, start fresh
        return {
          status: REOPEN_RESULT.NOT_FOUND,
          message: 'لم أجد طلب سابق لم يكتمل. هل تريد بدء طلب جديد؟',
          suggestNewOrder: true,
        };
      }

      // Check if order is already completed/delivered
      if (['DELIVERED', 'SHIPPED'].includes(order.status)) {
        return {
          status: REOPEN_RESULT.ALREADY_COMPLETE,
          order,
          message: this.getCompletedOrderMessage(order),
          suggestNewOrder: true,
        };
      }

      // Reopen the order in state machine
      const items = JSON.parse(order.items || '[]');
      
      await orderStateMachine.transition(conversationId, ORDER_EVENTS.START_ORDER, {
        companyId,
        userIdentifier,
        channelType,
        activeOrderId: order.id,
        items,
        customerName: order.customerName,
        customerPhone: order.customerPhone,
        customerEmail: order.customerEmail,
        customerAddress: order.customerAddress,
        reopenedFrom: order.orderNumber,
      });

      // Link conversation to order
      await prisma.conversation.update({
        where: { id: conversationId },
        data: { orderId: order.id },
      });

      logger.info(`Order ${order.orderNumber} reopened for conversation ${conversationId}`);

      return {
        status: REOPEN_RESULT.SUCCESS,
        order,
        message: this.getReopenMessage(order),
        currentState: ORDER_STATES.COLLECT_DETAILS,
      };
    } catch (error) {
      logger.error('Error reopening order:', error);
      return {
        status: REOPEN_RESULT.ERROR,
        message: `عذراً، حدث خطأ: ${error.message}`,
      };
    }
  }

  /**
   * Find order by ID or number
   */
  async findOrder(companyId, orderId, orderNumber) {
    const where = { companyId };
    
    if (orderId) {
      where.id = orderId;
    } else if (orderNumber) {
      where.orderNumber = orderNumber;
    }

    return prisma.order.findFirst({ where });
  }

  /**
   * Find incomplete order for user
   */
  async findIncompleteOrder(companyId, userIdentifier, conversationId) {
    // First check conversation link
    if (conversationId) {
      const conversation = await prisma.conversation.findUnique({
        where: { id: conversationId },
        include: { order: true },
      });
      
      if (conversation?.order && conversation.order.status === 'PENDING' && !conversation.order.confirmedAt) {
        return conversation.order;
      }
    }

    // Look for unconfirmed pending orders
    const cutoffDate = new Date(Date.now() - 48 * 60 * 60 * 1000); // 48 hours
    
    return prisma.order.findFirst({
      where: {
        companyId,
        userIdentifier,
        status: 'PENDING',
        confirmedAt: null,
        createdAt: { gte: cutoffDate },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Get message for reopened order
   */
  getReopenMessage(order) {
    const items = JSON.parse(order.items || '[]');
    const missingFields = [];

    if (!order.customerPhone) missingFields.push('رقم الهاتف');
    if (!order.customerAddress) missingFields.push('العنوان');
    if (items.length === 0) missingFields.push('المنتجات');

    let message = `🛒 تم استرجاع طلبك السابق (${order.orderNumber})!\n\n`;

    if (items.length > 0) {
      message += `📦 **المنتجات:**\n`;
      message += items.map(i => `• ${i.name} (${i.quantity})`).join('\n');
      message += '\n\n';
    }

    if (order.customerPhone) {
      message += `☎️ **الهاتف:** ${order.customerPhone}\n`;
    }
    if (order.customerAddress) {
      message += `📍 **العنوان:** ${order.customerAddress}\n`;
    }

    if (missingFields.length > 0) {
      message += `\n⚠️ **محتاج منك:**\n`;
      message += missingFields.map(f => `• ${f}`).join('\n');
      message += '\n\nابعتلي البيانات الناقصة عشان نقدر نكمل الطلب! 😊';
    } else {
      message += `\n✅ كل البيانات متوفرة! هل تريد تأكيد الطلب؟ اكتب "تأكيد" للإتمام.`;
    }

    return message;
  }

  /**
   * Get message for already completed order
   */
  getCompletedOrderMessage(order) {
    const statusArabic = {
      DELIVERED: 'تم التسليم',
      SHIPPED: 'تم الشحن',
    };

    return `📦 الطلب ${order.orderNumber} في حالة "${statusArabic[order.status] || order.status}".

هل تريد:
1️⃣ عمل **طلب جديد**
2️⃣ الاستفسار عن هذا الطلب

اكتب 1 أو 2 أو قولي اللي محتاجه!`;
  }

  /**
   * Get order details summary
   */
  getOrderSummary(order) {
    const items = JSON.parse(order.items || '[]');
    const itemsList = items.map(i => `• ${i.name} × ${i.quantity}`).join('\n');

    return {
      orderNumber: order.orderNumber,
      status: order.status,
      items: itemsList,
      total: `${order.total} ${order.currency}`,
      customer: {
        name: order.customerName,
        phone: order.customerPhone,
        address: order.customerAddress,
      },
      createdAt: order.createdAt,
    };
  }
}

export const reopenOrderHandler = new ReopenOrderHandler();
export { ReopenOrderHandler };



