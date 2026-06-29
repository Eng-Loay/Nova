/**
 * ===========================================
 * Modify Order Handler
 * ===========================================
 * Handles order modifications:
 * - Change quantities
 * - Add/remove items
 * - Update address
 * - Update contact info
 */

import { prisma } from '../../config/database.js';
import { logger } from '../../config/logger.js';
import { orderStateMachine, ORDER_EVENTS } from '../orderStateMachine.js';

export const MODIFY_RESULT = {
  SUCCESS: 'success',
  NOT_FOUND: 'not_found',
  NOT_MODIFIABLE: 'not_modifiable',
  VALIDATION_ERROR: 'validation_error',
  ERROR: 'error',
};

// Order statuses that can be modified
const MODIFIABLE_STATUSES = ['PENDING', 'PROCESSING'];

class ModifyOrderHandler {
  /**
   * Handle order modification
   */
  async handle({
    companyId,
    conversationId,
    orderId,
    orderNumber,
    modifications,
  }) {
    try {
      // Find order
      const order = await this.findOrder(companyId, orderId, orderNumber, conversationId);
      
      if (!order) {
        return {
          status: MODIFY_RESULT.NOT_FOUND,
          message: 'عذراً، لم أتمكن من العثور على الطلب. هل يمكنك إخباري برقم الطلب؟',
        };
      }

      // Check if modifiable
      if (!MODIFIABLE_STATUSES.includes(order.status)) {
        return {
          status: MODIFY_RESULT.NOT_MODIFIABLE,
          message: `عذراً، لا يمكن تعديل الطلب ${order.orderNumber} لأنه في حالة "${this.translateStatus(order.status)}".`,
          order,
        };
      }

      // Apply modifications
      const result = await this.applyModifications(order, modifications);

      if (!result.success) {
        return {
          status: MODIFY_RESULT.VALIDATION_ERROR,
          message: result.message,
          order,
        };
      }

      // Update state machine
      await orderStateMachine.transition(conversationId, ORDER_EVENTS.SHOW_SUMMARY, {
        activeOrderId: order.id,
      });

      logger.info(`Order ${order.orderNumber} modified successfully`);

      return {
        status: MODIFY_RESULT.SUCCESS,
        order: result.updatedOrder,
        changes: result.changes,
        message: this.getSuccessMessage(result.updatedOrder, result.changes),
        uiActions: {
          notifyDashboard: true,
          showSummary: true,
        },
      };
    } catch (error) {
      logger.error('Error modifying order:', error);
      return {
        status: MODIFY_RESULT.ERROR,
        message: `عذراً، حدث خطأ أثناء تعديل الطلب: ${error.message}`,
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
      // Try to find most recent order linked to this conversation
      return prisma.order.findFirst({
        where: {
          companyId,
          conversations: { some: { id: conversationId } },
          status: { in: MODIFIABLE_STATUSES },
        },
        orderBy: { createdAt: 'desc' },
      });
    }

    return prisma.order.findFirst({ where });
  }

  /**
   * Apply modifications to order
   */
  async applyModifications(order, modifications) {
    const changes = [];
    let items = JSON.parse(order.items || '[]');
    const updates = {};

    // Process each modification type
    if (modifications.addItems && modifications.addItems.length > 0) {
      for (const newItem of modifications.addItems) {
        items.push({
          name: newItem.name,
          quantity: newItem.quantity || 1,
          price: newItem.price || 0,
          image: newItem.image || null,
        });
        changes.push(`إضافة: ${newItem.name} (${newItem.quantity || 1})`);
      }
    }

    if (modifications.removeItems && modifications.removeItems.length > 0) {
      for (const itemToRemove of modifications.removeItems) {
        const index = items.findIndex(
          i => i.name.toLowerCase().includes(itemToRemove.toLowerCase())
        );
        if (index > -1) {
          changes.push(`حذف: ${items[index].name}`);
          items.splice(index, 1);
        }
      }
    }

    if (modifications.updateQuantities) {
      for (const [itemName, newQty] of Object.entries(modifications.updateQuantities)) {
        const item = items.find(
          i => i.name.toLowerCase().includes(itemName.toLowerCase())
        );
        if (item) {
          const oldQty = item.quantity;
          item.quantity = parseInt(newQty);
          changes.push(`تعديل كمية ${item.name}: ${oldQty} ← ${newQty}`);
        }
      }
    }

    if (modifications.address) {
      updates.customerAddress = modifications.address;
      changes.push(`تحديث العنوان: ${modifications.address}`);
    }

    if (modifications.phone) {
      const cleanPhone = modifications.phone.replace(/\s/g, '');
      if (!/^01[0125][0-9]{8}$/.test(cleanPhone)) {
        return {
          success: false,
          message: 'رقم الهاتف غير صالح. يجب أن يبدأ بـ 01 ويتكون من 11 رقم.',
        };
      }
      updates.customerPhone = cleanPhone;
      changes.push(`تحديث الهاتف: ${cleanPhone}`);
    }

    if (modifications.name) {
      updates.customerName = modifications.name;
      changes.push(`تحديث الاسم: ${modifications.name}`);
    }

    if (modifications.notes) {
      updates.notes = modifications.notes;
      changes.push(`إضافة ملاحظات: ${modifications.notes}`);
    }

    // Recalculate totals if items changed
    if (changes.some(c => c.includes('إضافة') || c.includes('حذف') || c.includes('كمية'))) {
      const subtotal = items.reduce(
        (sum, item) => sum + (item.price || 0) * (item.quantity || 1),
        0
      );
      updates.items = JSON.stringify(items);
      updates.subtotal = subtotal;
      updates.total = subtotal + parseFloat(order.tax || 0) + parseFloat(order.shipping || 0);
    }

    // Update order
    updates.updatedAt = new Date();
    updates.metadata = JSON.stringify({
      ...JSON.parse(order.metadata || '{}'),
      lastModified: new Date().toISOString(),
      modifications: [
        ...(JSON.parse(order.metadata || '{}').modifications || []),
        {
          timestamp: new Date().toISOString(),
          changes,
        },
      ],
    });

    const updatedOrder = await prisma.order.update({
      where: { id: order.id },
      data: updates,
    });

    return {
      success: true,
      updatedOrder,
      changes,
    };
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
   * Get success message
   */
  getSuccessMessage(order, changes) {
    const items = JSON.parse(order.items || '[]');
    const itemsList = items.map(i => `• ${i.name} (${i.quantity})`).join('\n');

    return `✅ تم تعديل الطلب ${order.orderNumber} بنجاح!

📝 **التعديلات:**
${changes.map(c => `• ${c}`).join('\n')}

📦 **المنتجات الحالية:**
${itemsList}

💰 **الإجمالي الجديد:** ${order.total} ${order.currency}

هل تريد تأكيد هذه التعديلات؟ اكتب "تأكيد" للموافقة أو "تعديل" لمزيد من التغييرات.`;
  }

  /**
   * Parse modification intent from message
   */
  parseModificationIntent(message, currentItems) {
    const lowerMessage = message.toLowerCase();
    const modifications = {};

    // Detect quantity changes
    const qtyMatch = lowerMessage.match(
      /(?:غير|عدل|خلي)\s*(?:الكمية|الكميه)?\s*(?:لـ?|ل)?\s*(\d+)/
    );
    if (qtyMatch && currentItems.length > 0) {
      // Apply to first item if not specified
      modifications.updateQuantities = {
        [currentItems[0].name]: qtyMatch[1],
      };
    }

    // Detect add item
    const addMatch = lowerMessage.match(
      /(?:اضيف|ضيف|زود)\s+(.+?)(?:\s+\d+)?$/
    );
    if (addMatch) {
      modifications.addItems = [{
        name: addMatch[1].trim(),
        quantity: 1,
      }];
    }

    // Detect remove item
    const removeMatch = lowerMessage.match(
      /(?:شيل|احذف|الغي)\s+(.+)/
    );
    if (removeMatch) {
      modifications.removeItems = [removeMatch[1].trim()];
    }

    // Detect address change
    if (lowerMessage.includes('العنوان') || lowerMessage.includes('عنوان')) {
      const addressMatch = message.match(
        /(?:العنوان|عنوان)[:\s]*(.+)/i
      );
      if (addressMatch) {
        modifications.address = addressMatch[1].trim();
      }
    }

    return modifications;
  }
}

export const modifyOrderHandler = new ModifyOrderHandler();
export { ModifyOrderHandler };



