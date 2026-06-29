/**
 * ===========================================
 * Create Order Handler
 * ===========================================
 * Handles order creation with validation and
 * sends order to dashboard/orders page
 */

import { prisma } from '../../config/database.js';
import { logger } from '../../config/logger.js';
import { orderStateMachine, ORDER_STATES, ORDER_EVENTS, COMPANY_TYPES } from '../orderStateMachine.js';
import { orderContextService } from './orderContext.service.js';

/**
 * Create order handler result
 */
export const ORDER_RESULT = {
  SUCCESS: 'success',
  INCOMPLETE: 'incomplete',
  DUPLICATE: 'duplicate',
  VALIDATION_ERROR: 'validation_error',
  ERROR: 'error',
};

class CreateOrderHandler {
  /**
   * Handle order creation
   */
  async handle({
    companyId,
    conversationId,
    userIdentifier,
    channelType,
    orderData,
    customerImages = [],
  }) {
    const startTime = Date.now();

    try {
      // Get company
      const company = await prisma.company.findUnique({
        where: { id: companyId },
      });

      if (!company) {
        return this.errorResult('Company not found');
      }

      // Determine company type
      const companyType = this.getCompanyType(company);

      // Get current state
      const currentState = await orderStateMachine.getCurrentState(conversationId);

      // Validate required fields
      const validation = await this.validateOrderData(orderData, companyType);
      if (!validation.isValid) {
        return {
          status: ORDER_RESULT.INCOMPLETE,
          missingFields: validation.missingFields,
          extractedData: orderData,
          message: this.getMissingFieldsMessage(validation.missingFields, companyType),
        };
      }

      // Check for duplicate orders
      const duplicate = await this.checkDuplicate(companyId, conversationId, orderData);
      if (duplicate) {
        logger.info(`Duplicate order detected: ${duplicate.orderNumber}`);
        return {
          status: ORDER_RESULT.DUPLICATE,
          order: duplicate,
          message: `الطلب موجود بالفعل برقم ${duplicate.orderNumber}`,
        };
      }

      // Merge with cached customer details
      const cachedDetails = await orderContextService.getReusableCustomerDetails(
        companyId,
        userIdentifier
      );
      const mergedData = this.mergeWithCachedDetails(orderData, cachedDetails);

      // Match products with database to get real prices
      const processedItems = await this.processOrderItems(companyId, mergedData.items);

      // Validate items before proceeding
      if (!processedItems || processedItems.length === 0) {
        return {
          status: ORDER_RESULT.INCOMPLETE,
          missingFields: ['المنتجات'],
          extractedData: orderData,
          message: '⚠️ لم يتم العثور على منتجات صحيحة في الطلب. يرجى التأكد من اختيار المنتجات بشكل صحيح.',
        };
      }

      // Calculate totals with double-check for accuracy
      const { subtotal, tax, shipping, total } = this.calculateTotals(
        processedItems,
        company
      );

      // Double-check calculation
      const recalculatedSubtotal = processedItems.reduce(
        (sum, item) => {
          const price = parseFloat(item.price) || 0;
          const quantity = parseInt(item.quantity) || 1;
          return sum + (price * quantity);
        },
        0
      );
      
      const recalculatedTotal = recalculatedSubtotal + tax + shipping;
      
      // Log calculation details for debugging
      logger.info(`[ORDER CALCULATION] Items: ${processedItems.length}, Subtotal: ${subtotal}, Recalculated: ${recalculatedSubtotal}, Total: ${total}, Recalculated Total: ${recalculatedTotal}`);
      
      // Use recalculated values if there's a significant difference (> 0.01)
      const finalSubtotal = Math.abs(subtotal - recalculatedSubtotal) > 0.01 ? recalculatedSubtotal : subtotal;
      const finalTotal = Math.abs(total - recalculatedTotal) > 0.01 ? recalculatedTotal : total;
      
      if (Math.abs(subtotal - recalculatedSubtotal) > 0.01 || Math.abs(total - recalculatedTotal) > 0.01) {
        logger.warn(`[ORDER CALCULATION] ⚠️ Calculation mismatch detected! Original: ${subtotal}/${total}, Recalculated: ${recalculatedSubtotal}/${recalculatedTotal}`);
      }

      // ===========================================
      // CRITICAL: Payment Validation Layer
      // ===========================================
      // Validate payment requirements BEFORE creating order
      // This prevents order confirmation without verified payment
      const { paymentValidationService } = await import('../../services/paymentValidation.service.js');
      const paymentValidation = await paymentValidationService.validatePaymentRequirements({
        companyId,
        conversationId,
        items: processedItems,
        customerImages,
      });

      if (!paymentValidation.valid) {
        logger.warn(`[ORDER VALIDATION] ❌ Payment validation failed - blocking order creation. Reason: ${paymentValidation.reason}`);
        return {
          status: ORDER_RESULT.INCOMPLETE,
          missingFields: paymentValidation.requiresTransferScreenshot ? ['سكرين شوت التحويل'] : ['الدفع'],
          extractedData: orderData,
          message: paymentValidation.message || '⚠️ يجب التحقق من الدفع قبل تأكيد الطلب',
          paymentRequired: true,
          requiresTransferScreenshot: paymentValidation.requiresTransferScreenshot || false,
        };
      }

      // Payment validation passed (either not required or verified)
      logger.info(`[ORDER VALIDATION] ✅ Payment validation passed. Required: ${paymentValidation.paymentRequired}, Verified: ${paymentValidation.paymentVerified || false}`);

      // Generate order number
      const orderNumber = await this.generateOrderNumber(companyId);

      // Prepare customer images
      const allImages = this.collectImages(customerImages, processedItems, currentState);

      // Create order in database
      const order = await prisma.order.create({
        data: {
          companyId,
          orderNumber,
          customerName: mergedData.name || mergedData.customerName || 'عميل',
          customerEmail: mergedData.email || mergedData.customerEmail || null,
          customerPhone: (mergedData.phone || mergedData.customerPhone || '').replace(/\s/g, ''),
          customerAddress: mergedData.address || mergedData.customerAddress || null,
          items: JSON.stringify(processedItems),
          customerImages: allImages.length > 0 ? JSON.stringify(allImages) : null,
          subtotal: finalSubtotal,
          tax,
          shipping,
          total: finalTotal,
          currency: company.currency || 'EGP',
          status: 'PENDING',
          channelType,
          userIdentifier,
          notes: mergedData.notes || null,
          metadata: JSON.stringify({
            source: 'ai_bot',
            channelType,
            conversationId,
            createdAt: new Date().toISOString(),
          }),
          confirmedAt: new Date(),
        },
      });

      // Link order to conversation
      await prisma.conversation.update({
        where: { id: conversationId },
        data: { orderId: order.id },
      });

      // Update state machine
      await orderStateMachine.transition(conversationId, ORDER_EVENTS.COMPLETE, {
        activeOrderId: order.id,
        companyId,
        userIdentifier,
        channelType,
      });

      // Update customer cache
      await this.updateCustomerCache(
        companyId,
        userIdentifier,
        channelType,
        mergedData,
        conversationId
      );

      logger.info(`Order created: ${orderNumber} for company ${companyId} in ${Date.now() - startTime}ms`);

      return {
        status: ORDER_RESULT.SUCCESS,
        order,
        orderNumber: order.orderNumber,
        orderId: order.id,
        items: processedItems,
        total,
        message: this.getSuccessMessage(order, companyType),
        uiActions: {
          notifyDashboard: true,
          sendConfirmation: true,
        },
      };
    } catch (error) {
      logger.error('Error creating order:', error);
      return this.errorResult(error.message);
    }
  }

  /**
   * Get company type from business settings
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
   * Validate order data - with flexible phone validation
   */
  async validateOrderData(data, companyType) {
    const missingFields = [];

    // Phone validation - more flexible to accept various formats
    const phone = data.phone || data.customerPhone;
    const cleanPhone = phone ? phone.replace(/[\s\-\.]/g, '') : '';
    
    // Accept: Egyptian mobile (01X), landline (02X), with/without country code, or international
    const isValidPhone = cleanPhone && (
      /^01[0125][0-9]{8}$/.test(cleanPhone) ||       // Standard Egyptian mobile
      /^02[0-9]{8,9}$/.test(cleanPhone) ||            // Egyptian landline
      /^\+201[0125][0-9]{8}$/.test(cleanPhone) ||     // With country code +20
      /^201[0125][0-9]{8}$/.test(cleanPhone) ||       // Country code without +
      (cleanPhone.length >= 10 && cleanPhone.length <= 15 && /^[0-9+]+$/.test(cleanPhone)) // Flexible international
    );
    
    if (!isValidPhone) {
      missingFields.push('رقم الهاتف');
    }

    // Type-specific validation
    switch (companyType) {
      case COMPANY_TYPES.STORE:
        // Store needs items and address
        if (!data.items || data.items.length === 0) {
          missingFields.push('المنتجات');
        }
        const address = data.address || data.customerAddress;
        // More lenient: accept address with at least 5 characters (Arabic text)
        if (!address || address.trim().length < 5) {
          missingFields.push('العنوان التفصيلي');
        }
        break;

      case COMPANY_TYPES.SERVICES:
        // Services need name
        if (!data.name && !data.customerName) {
          missingFields.push('الاسم');
        }
        break;

      case COMPANY_TYPES.ACADEMY:
        // Academy needs name
        if (!data.name && !data.customerName) {
          missingFields.push('الاسم');
        }
        break;
    }

    return {
      isValid: missingFields.length === 0,
      missingFields,
    };
  }

  /**
   * Check for duplicate orders
   */
  async checkDuplicate(companyId, conversationId, orderData) {
    const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);
    
    const duplicate = await prisma.order.findFirst({
      where: {
        companyId,
        conversations: { some: { id: conversationId } },
        createdAt: { gte: fiveMinutesAgo },
        customerPhone: (orderData.phone || orderData.customerPhone || '').replace(/\s/g, ''),
      },
    });

    return duplicate;
  }

  /**
   * Merge order data with cached customer details
   */
  mergeWithCachedDetails(orderData, cachedDetails) {
    if (!cachedDetails) return orderData;

    return {
      ...orderData,
      name: orderData.name || orderData.customerName || cachedDetails.name,
      phone: orderData.phone || orderData.customerPhone || cachedDetails.phone,
      email: orderData.email || orderData.customerEmail || cachedDetails.email,
      address: orderData.address || orderData.customerAddress || cachedDetails.address,
    };
  }

  /**
   * Process order items and match with database products
   */
  async processOrderItems(companyId, items) {
    if (!items || items.length === 0) return [];

    const processedItems = [];

    for (const item of items) {
      const itemName = item.name?.toLowerCase()?.trim();
      if (!itemName) continue;

      // Search for matching product
      const matchingProduct = await prisma.product.findFirst({
        where: {
          companyId,
          inStock: true,
          OR: [
            { title: { contains: itemName } },
            { title: { contains: item.name } },
          ],
        },
      });

      let finalPrice = 0;
      let finalQuantity = 1;

      if (matchingProduct) {
        finalPrice = parseFloat(matchingProduct.price) || 0;
        finalQuantity = parseInt(item.quantity) || 1;
        
        processedItems.push({
          name: matchingProduct.title,
          productId: matchingProduct.id,
          quantity: finalQuantity,
          price: finalPrice,
          image: item.image || matchingProduct.image || null,
          currency: matchingProduct.currency || 'EGP',
        });
      } else {
        // Keep original item if no match
        finalPrice = parseFloat(item.price) || 0;
        finalQuantity = parseInt(item.quantity) || 1;
        
        processedItems.push({
          name: item.name,
          quantity: finalQuantity,
          price: finalPrice,
          image: item.image || null,
        });
      }

      // IMPORTANT: Skip items with zero price or zero quantity
      // These should not be included in the order
      if (finalPrice <= 0 || finalQuantity <= 0) {
        logger.warn(`Skipping item with invalid price/quantity: ${item.name} (price: ${finalPrice}, quantity: ${finalQuantity})`);
        processedItems.pop(); // Remove the last added item
      }
    }

    return processedItems;
  }

  /**
   * Calculate order totals with double-check for accuracy
   */
  calculateTotals(items, company) {
    // Filter out items with invalid price or quantity
    const validItems = items.filter(item => {
      const price = parseFloat(item.price) || 0;
      const quantity = parseInt(item.quantity) || 0;
      const hasName = item.name && item.name.trim().length > 0;
      return price > 0 && quantity > 0 && hasName;
    });

    if (validItems.length === 0) {
      logger.warn('No valid items found for order calculation');
      return {
        subtotal: 0,
        tax: 0,
        shipping: 0,
        total: 0,
      };
    }

    // Calculate subtotal with detailed logging
    let subtotal = 0;
    for (const item of validItems) {
      const price = parseFloat(item.price) || 0;
      const quantity = parseInt(item.quantity) || 1;
      const itemTotal = price * quantity;
      subtotal += itemTotal;
      logger.debug(`[CALC] Item: ${item.name}, Price: ${price}, Qty: ${quantity}, Item Total: ${itemTotal}`);
    }

    const tax = 0; // Can be configured per company
    const shipping = parseFloat(company.shippingFees || company.defaultShippingFee) || 0;
    const total = subtotal + tax + shipping;

    // Round to 2 decimal places to avoid floating point errors
    const roundedSubtotal = Math.round(subtotal * 100) / 100;
    const roundedTax = Math.round(tax * 100) / 100;
    const roundedShipping = Math.round(shipping * 100) / 100;
    const roundedTotal = Math.round(total * 100) / 100;

    logger.info(`[ORDER CALC] Calculated totals: ${validItems.length} items, subtotal=${roundedSubtotal}, tax=${roundedTax}, shipping=${roundedShipping}, total=${roundedTotal}`);

    return {
      subtotal: roundedSubtotal,
      tax: roundedTax,
      shipping: roundedShipping,
      total: roundedTotal,
    };
  }

  /**
   * Generate unique order number
   */
  async generateOrderNumber(companyId) {
    const count = await prisma.order.count({ where: { companyId } });
    const timestamp = Date.now().toString(36).toUpperCase();
    const sequence = (count + 1).toString().padStart(4, '0');
    return `ORD-${timestamp}-${sequence}`;
  }

  /**
   * Collect all customer images from all sources
   * This ensures ALL images sent during the conversation are included in the order
   */
  collectImages(customerImages, items, state) {
    const allImages = [];
    const seenUrls = new Set(); // Track unique URLs to avoid duplicates

    // Helper to add image if unique
    const addImage = (url) => {
      if (url && typeof url === 'string' && !seenUrls.has(url)) {
        // Validate URL format
        if (url.startsWith('data:image') || url.startsWith('http') || url.startsWith('/')) {
          seenUrls.add(url);
          allImages.push(url);
        }
      }
    };

    // From customer images param (these are images passed during order creation)
    if (customerImages && Array.isArray(customerImages)) {
      customerImages.forEach(img => {
        const url = typeof img === 'string' ? img : img.url;
        addImage(url);
      });
    }

    // From items - each item may have its own image
    if (items && Array.isArray(items)) {
      for (const item of items) {
        if (item.image) {
          addImage(item.image);
        }
      }
    }

    // From state - images stored in conversation state
    if (state?.data?.images) {
      for (const img of state.data.images) {
        const url = typeof img === 'string' ? img : img.url;
        addImage(url);
      }
    }

    // From state orderImages (conversation state manager stores images here)
    if (state?.data?.orderImages) {
      try {
        const orderImages = typeof state.data.orderImages === 'string' 
          ? JSON.parse(state.data.orderImages) 
          : state.data.orderImages;
        
        if (Array.isArray(orderImages)) {
          orderImages.forEach(img => {
            const url = typeof img === 'string' ? img : img.url;
            addImage(url);
          });
        }
      } catch (e) {
        // Ignore parse errors
      }
    }

    logger.info(`Collected ${allImages.length} unique images for order`);
    return allImages;
  }

  /**
   * Update customer cache
   */
  async updateCustomerCache(companyId, userIdentifier, channelType, data, conversationId) {
    try {
      await prisma.conversationState.upsert({
        where: { conversationId },
        update: {
          cachedCustomerName: data.name || data.customerName || null,
          cachedCustomerPhone: (data.phone || data.customerPhone || '').replace(/\s/g, ''),
          cachedCustomerEmail: data.email || data.customerEmail || null,
          cachedCustomerAddress: data.address || data.customerAddress || null,
          lastInteraction: new Date(),
        },
        create: {
          conversationId,
          companyId,
          userIdentifier,
          channelType,
          cachedCustomerName: data.name || data.customerName || null,
          cachedCustomerPhone: (data.phone || data.customerPhone || '').replace(/\s/g, ''),
          cachedCustomerEmail: data.email || data.customerEmail || null,
          cachedCustomerAddress: data.address || data.customerAddress || null,
        },
      });
    } catch (error) {
      logger.warn('Failed to update customer cache:', error.message);
    }
  }

  /**
   * Get missing fields message
   */
  getMissingFieldsMessage(missingFields, companyType) {
    const isService = companyType === COMPANY_TYPES.SERVICES;
    const isAcademy = companyType === COMPANY_TYPES.ACADEMY;

    const fieldsList = missingFields.map(f => `• ${f}`).join('\n');

    if (isService) {
      return `⚠️ محتاج منك بعض البيانات عشان فريقنا يقدر يتواصل معاك:
${fieldsList}

ممكن تبعتلي ${missingFields.join('، ')}؟ 😊`;
    }

    if (isAcademy) {
      return `⚠️ محتاج بعض البيانات للتسجيل:
${fieldsList}

من فضلك أرسل ${missingFields.join(' و ')} 📚`;
    }

    return `⚠️ عشان نقدر نكمل الطلب، محتاج منك:
${fieldsList}

يرجى تزويدنا بـ${missingFields.join('، ')} لإتمام الطلب.`;
  }

  /**
   * Get success message
   */
  getSuccessMessage(order, companyType) {
    const items = JSON.parse(order.items || '[]');
    const itemNames = items.map(i => `• ${i.name} (${i.quantity})`).join('\n');

    const isService = companyType === COMPANY_TYPES.SERVICES;

    if (isService) {
      return `✅ تم استلام طلبك بنجاح!

🆔 **رقم الطلب:** ${order.orderNumber}

👤 **الاسم:** ${order.customerName}
☎️ **الهاتف:** ${order.customerPhone}

فريقنا هيتواصل معاك في أقرب وقت! 🚀
شكراً لثقتك فينا 💙`;
    }

    return `✅ تم تأكيد طلبك بنجاح!

🆔 **رقم الطلب:** ${order.orderNumber}

📦 **المنتجات:**
${itemNames}

💰 **الإجمالي:** ${order.total} ${order.currency}

👤 **الاسم:** ${order.customerName}
☎️ **الهاتف:** ${order.customerPhone}
📍 **العنوان:** ${order.customerAddress}

هيتم التواصل معاك لتأكيد التوصيل! 🚚
شكراً لثقتك فينا 💙`;
  }

  /**
   * Return error result
   */
  errorResult(message) {
    return {
      status: ORDER_RESULT.ERROR,
      error: message,
      message: `عذراً، حدث خطأ: ${message}`,
    };
  }
}

export const createOrderHandler = new CreateOrderHandler();
export { CreateOrderHandler };

