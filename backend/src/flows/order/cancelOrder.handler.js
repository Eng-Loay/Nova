/**
 * ===========================================
 * Cancel Order Handler
 * ===========================================
 * Handles order cancellation with proper
 * confirmation and state management
 */

import { prisma } from '../../config/database.js';
import { logger } from '../../config/logger.js';
import { orderStateMachine, ORDER_EVENTS } from '../orderStateMachine.js';

export const CANCEL_RESULT = {
  SUCCESS: 'success',
  NOT_FOUND: 'not_found',
  NOT_CANCELLABLE: 'not_cancellable',
  NEEDS_CONFIRMATION: 'needs_confirmation',
  ERROR: 'error',
};

// Order statuses that can be cancelled
const CANCELLABLE_STATUSES = ['PENDING', 'PROCESSING'];

class CancelOrderHandler {
  /**
   * Handle order cancellation
   */
  async handle({
    companyId,
    conversationId,
    orderId,
    orderNumber,
    reason,
    confirmed = false,
  }) {
    try {
      // Find order
      const order = await this.findOrder(companyId, orderId, orderNumber, conversationId);
      
      if (!order) {
        return {
          status: CANCEL_RESULT.NOT_FOUND,
          message: 'عذراً، لم أتمكن من العثور على الطلب. هل يمكنك إخباري برقم الطلب؟',
        };
      }

      // Check if cancellable
      if (!CANCELLABLE_STATUSES.includes(order.status)) {
        return {
          status: CANCEL_RESULT.NOT_CANCELLABLE,
          message: `عذراً، لا يمكن إلغاء الطلب ${order.orderNumber} لأنه في حالة "${this.translateStatus(order.status)}".

إذا كنت تحتاج مساعدة، يرجى التواصل مع خدمة العملاء.`,
          order,
        };
      }

      // If not confirmed, ask for confirmation
      if (!confirmed) {
        await orderStateMachine.transition(conversationId, ORDER_EVENTS.CANCEL, {
          pendingCancelOrderId: order.id,
        });

        return {
          status: CANCEL_RESULT.NEEDS_CONFIRMATION,
          order,
          message: this.getConfirmationMessage(order),
        };
      }

      // Perform cancellation
      const cancelledOrder = await prisma.order.update({
        where: { id: order.id },
        data: {
          status: 'CANCELLED',
          notes: this.appendNote(order.notes, reason || 'إلغاء من قبل العميل'),
          metadata: JSON.stringify({
            ...JSON.parse(order.metadata || '{}'),
            cancelledAt: new Date().toISOString(),
            cancelReason: reason || 'customer_request',
            cancelledVia: 'ai_bot',
          }),
        },
      });

      // Update state machine
      await orderStateMachine.transition(conversationId, ORDER_EVENTS.CONFIRM, {
        activeOrderId: null,
      });

      // Unlink from conversation
      await prisma.conversation.update({
        where: { id: conversationId },
        data: { orderId: null },
      });

      logger.info(`Order ${order.orderNumber} cancelled successfully`);

      return {
        status: CANCEL_RESULT.SUCCESS,
        order: cancelledOrder,
        message: this.getSuccessMessage(cancelledOrder),
        uiActions: {
          notifyDashboard: true,
        },
      };
    } catch (error) {
      logger.error('Error cancelling order:', error);
      return {
        status: CANCEL_RESULT.ERROR,
        message: `عذراً، حدث خطأ أثناء إلغاء الطلب: ${error.message}`,
      };
    }
  }

  /**
   * Find order by ID, number, or conversation
   */
  async findOrder(companyId, orderId, orderNumber, conversationId) {
    const where = { companyId };

    if (orderId) {
      where.id = orderId;
    } else if (orderNumber) {
      where.orderNumber = orderNumber;
    } else if (conversationId) {
      // Find from conversation
      const conversation = await prisma.conversation.findUnique({
        where: { id: conversationId },
        include: { order: true },
      });
      if (conversation?.order) {
        return conversation.order;
      }
      // Try to find most recent cancellable order
      return prisma.order.findFirst({
        where: {
          companyId,
          conversations: { some: { id: conversationId } },
          status: { in: CANCELLABLE_STATUSES },
        },
        orderBy: { createdAt: 'desc' },
      });
    }

    return prisma.order.findFirst({ where });
  }

  /**
   * Translate order status
   */
  translateStatus(status) {
    const translations = {
      PENDING: 'قيد الانتظار',
      PROCESSING: 'قيد التجهيز',
      SHIPPED: 'تم الشحن',
      DELIVERED: 'تم التسليم',
      CANCELLED: 'ملغي',
      REFUNDED: 'مسترد',
    };
    return translations[status] || status;
  }

  /**
   * Append note to existing notes
   */
  appendNote(existingNotes, newNote) {
    const timestamp = new Date().toLocaleDateString('ar-EG');
    const noteWithTime = `[${timestamp}] ${newNote}`;
    
    if (existingNotes) {
      return `${existingNotes}\n${noteWithTime}`;
    }
    return noteWithTime;
  }

  /**
   * Get confirmation message
   */
  getConfirmationMessage(order) {
    const items = JSON.parse(order.items || '[]');
    const itemsList = items.map(i => `• ${i.name} (${i.quantity})`).join('\n');

    return `⚠️ هل أنت متأكد من إلغاء الطلب التالي؟

🆔 **رقم الطلب:** ${order.orderNumber}

📦 **المنتجات:**
${itemsList}

💰 **الإجمالي:** ${order.total} ${order.currency}

اكتب "نعم" أو "تأكيد" لإلغاء الطلب، أو "لا" للإبقاء عليه.`;
  }

  /**
   * Get success message
   */
  getSuccessMessage(order) {
    return `✅ تم إلغاء الطلب ${order.orderNumber} بنجاح.

إذا كنت تريد طلب شيء آخر، فقط قولي وأنا هساعدك! 😊`;
  }

  /**
   * Detect cancel intent from message
   */
  detectCancelIntent(message) {
    const lowerMessage = message.toLowerCase().trim();
    
    const cancelPatterns = [
      'الغي', 'إلغاء', 'الغاء', 'الغي الطلب', 'مش عايز',
      'cancel', 'cancel order', 'الغيه', 'الغيها'
    ];

    return cancelPatterns.some(p => lowerMessage.includes(p));
  }

  /**
   * Detect confirmation of cancel from message
   */
  detectCancelConfirmation(message) {
    const lowerMessage = message.toLowerCase().trim();
    
    const confirmPatterns = ['نعم', 'ايوا', 'ايوه', 'اه', 'تأكيد', 'اكد', 'yes', 'ok'];
    const declinePatterns = ['لا', 'لأ', 'مش عايز', 'خلاص', 'no', 'cancel'];

    if (confirmPatterns.some(p => lowerMessage.includes(p))) {
      return 'confirm';
    }
    if (declinePatterns.some(p => lowerMessage.includes(p))) {
      return 'decline';
    }
    return null;
  }
}

export const cancelOrderHandler = new CancelOrderHandler();
export { CancelOrderHandler };



