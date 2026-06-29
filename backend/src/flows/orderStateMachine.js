/**
 * ===========================================
 * Order State Machine
 * ===========================================
 * Explicit state machine for order flow management:
 * idle → qualify → collect_details → summary → confirm → order_created → post_sale
 *
 * Supports three company types:
 * - STORE: E-commerce orders
 * - SERVICES: Lead/service requests
 * - ACADEMY: Course/training enrollments
 */

import { prisma } from '../config/database.js';
import { logger } from '../config/logger.js';

// ===========================================
// State Definitions
// ===========================================
export const ORDER_STATES = {
  IDLE: 'idle',                       // No active order flow
  QUALIFY: 'qualify',                 // Qualifying customer intent
  COLLECT_DETAILS: 'collect_details', // Collecting order/lead details
  SUMMARY: 'summary',                 // Showing order summary
  CONFIRM: 'confirm',                 // Waiting for confirmation
  ORDER_CREATED: 'order_created',     // Order successfully created
  POST_SALE: 'post_sale',             // Post-sale follow-up
  MODIFY: 'modify',                   // Modifying existing order
  CANCEL: 'cancel',                   // Cancelling order
};

// ===========================================
// Company Types
// ===========================================
export const COMPANY_TYPES = {
  STORE: 'ecommerce',      // Online store
  SERVICES: 'services',    // Service provider
  ACADEMY: 'academy',      // Educational/training
};

// ===========================================
// Transition Events
// ===========================================
export const ORDER_EVENTS = {
  START_ORDER: 'start_order',
  NEW_ORDER: 'new_order',
  PROVIDE_DETAILS: 'provide_details',
  SHOW_SUMMARY: 'show_summary',
  CONFIRM: 'confirm',
  DECLINE: 'decline',
  MODIFY: 'modify',
  CANCEL: 'cancel',
  COMPLETE: 'complete',
  RESET: 'reset',
  TIMEOUT: 'timeout',
};

// ===========================================
// Required Fields by Company Type
// ===========================================
export const REQUIRED_FIELDS = {
  [COMPANY_TYPES.STORE]: {
    essential: ['phone', 'address', 'items'],
    optional: ['name', 'email', 'notes'],
  },
  [COMPANY_TYPES.SERVICES]: {
    essential: ['phone', 'name'],
    optional: ['email', 'serviceType', 'notes'],
  },
  [COMPANY_TYPES.ACADEMY]: {
    essential: ['phone', 'name'],
    optional: ['email', 'courseInterest', 'notes'],
  },
};

// ===========================================
// State Transitions Map
// ===========================================
const STATE_TRANSITIONS = {
  [ORDER_STATES.IDLE]: {
    [ORDER_EVENTS.START_ORDER]: ORDER_STATES.QUALIFY,
    [ORDER_EVENTS.NEW_ORDER]: ORDER_STATES.QUALIFY,
  },
  [ORDER_STATES.QUALIFY]: {
    [ORDER_EVENTS.PROVIDE_DETAILS]: ORDER_STATES.COLLECT_DETAILS,
    [ORDER_EVENTS.DECLINE]: ORDER_STATES.IDLE,
    [ORDER_EVENTS.RESET]: ORDER_STATES.IDLE,
  },
  [ORDER_STATES.COLLECT_DETAILS]: {
    [ORDER_EVENTS.PROVIDE_DETAILS]: ORDER_STATES.COLLECT_DETAILS, // Stay collecting
    [ORDER_EVENTS.SHOW_SUMMARY]: ORDER_STATES.SUMMARY,
    [ORDER_EVENTS.CANCEL]: ORDER_STATES.CANCEL,
    [ORDER_EVENTS.RESET]: ORDER_STATES.IDLE,
  },
  [ORDER_STATES.SUMMARY]: {
    [ORDER_EVENTS.CONFIRM]: ORDER_STATES.CONFIRM,
    [ORDER_EVENTS.MODIFY]: ORDER_STATES.MODIFY,
    [ORDER_EVENTS.DECLINE]: ORDER_STATES.IDLE,
    [ORDER_EVENTS.RESET]: ORDER_STATES.IDLE,
  },
  [ORDER_STATES.CONFIRM]: {
    [ORDER_EVENTS.COMPLETE]: ORDER_STATES.ORDER_CREATED,
    [ORDER_EVENTS.MODIFY]: ORDER_STATES.MODIFY,
    [ORDER_EVENTS.DECLINE]: ORDER_STATES.IDLE,
  },
  [ORDER_STATES.ORDER_CREATED]: {
    [ORDER_EVENTS.NEW_ORDER]: ORDER_STATES.QUALIFY,
    [ORDER_EVENTS.MODIFY]: ORDER_STATES.MODIFY,
    [ORDER_EVENTS.CANCEL]: ORDER_STATES.CANCEL,
    [ORDER_EVENTS.RESET]: ORDER_STATES.POST_SALE,
  },
  [ORDER_STATES.POST_SALE]: {
    [ORDER_EVENTS.NEW_ORDER]: ORDER_STATES.QUALIFY,
    [ORDER_EVENTS.START_ORDER]: ORDER_STATES.QUALIFY,
    [ORDER_EVENTS.RESET]: ORDER_STATES.IDLE,
  },
  [ORDER_STATES.MODIFY]: {
    [ORDER_EVENTS.PROVIDE_DETAILS]: ORDER_STATES.COLLECT_DETAILS,
    [ORDER_EVENTS.SHOW_SUMMARY]: ORDER_STATES.SUMMARY,
    [ORDER_EVENTS.CANCEL]: ORDER_STATES.CANCEL,
    [ORDER_EVENTS.RESET]: ORDER_STATES.IDLE,
  },
  [ORDER_STATES.CANCEL]: {
    [ORDER_EVENTS.CONFIRM]: ORDER_STATES.IDLE,
    [ORDER_EVENTS.DECLINE]: ORDER_STATES.COLLECT_DETAILS,
    [ORDER_EVENTS.RESET]: ORDER_STATES.IDLE,
  },
};

// ===========================================
// Intent Detection Patterns
// ===========================================
const INTENT_PATTERNS = {
  newOrder: [
    'طلب جديد', 'أوردر جديد', 'اوردر جديد', 'عايز اطلب', 'عايز اوردر',
    'طلب تاني', 'اوردر تاني', 'new order', 'want to order', 'أريد الطلب',
    'عاوز اشتري', 'محتاج', 'ابغى اطلب', 'ابي اطلب'
  ],
  confirm: [
    'أكد', 'أكدلي', 'تأكيد', 'اكد', 'اكدلي', 'نعم', 'تمام', 'موافق',
    'صحيح', 'صح', 'ماشي', 'اوك', 'اوكي', 'حاضر', 'ايوا', 'ايوه',
    'ايوة', 'yes', 'ok', 'okay', 'confirm', 'done', 'yup', 'yep', 'تم'
  ],
  decline: [
    'الغاء', 'إلغاء', 'لا', 'لأ', 'مش عايز', 'متكملش', 'cancel', 'no',
    'stop', 'مش محتاج', 'خلاص', 'بلاش'
  ],
  modify: [
    'عدل', 'تعديل', 'غير', 'تغيير', 'عايز اعدل', 'modify', 'change',
    'edit', 'update', 'اضيف', 'شيل', 'احذف'
  ],
  askPrevious: [
    'الطلب السابق', 'طلبي', 'فين الطلب', 'اخر طلب', 'previous order',
    'my order', 'where is my order', 'حالة الطلب', 'order status'
  ],
  greeting: [
    'السلام', 'مرحبا', 'اهلا', 'هاي', 'hi', 'hello', 'hey', 'صباح', 'مساء'
  ],
};

// ===========================================
// Order State Machine Class
// ===========================================
class OrderStateMachine {
  /**
   * Get the current state for a conversation
   */
  async getCurrentState(conversationId) {
    const state = await prisma.conversationState.findUnique({
      where: { conversationId },
    });

    if (!state) {
      return {
        state: ORDER_STATES.IDLE,
        data: {},
        lastTransition: null,
      };
    }

    // Parse stored state
    let parsedData = {};
    try {
      parsedData = state.orderItems ? JSON.parse(state.orderItems) : {};
    } catch (e) {
      parsedData = {};
    }

    // Map legacy orderStatus to new state
    const legacyMapping = {
      'NONE': ORDER_STATES.IDLE,
      'COLLECTING': ORDER_STATES.COLLECT_DETAILS,
      'PENDING_CONFIRMATION': ORDER_STATES.SUMMARY,
      'CONFIRMED': ORDER_STATES.CONFIRM,
      'COMPLETED': ORDER_STATES.ORDER_CREATED,
    };

    const currentState = parsedData.flowState || 
                        legacyMapping[state.orderStatus] || 
                        ORDER_STATES.IDLE;

    return {
      stateId: state.id,
      state: currentState,
      data: {
        items: parsedData.items || [],
        customerName: state.cachedCustomerName,
        customerPhone: state.cachedCustomerPhone,
        customerEmail: state.cachedCustomerEmail,
        customerAddress: state.cachedCustomerAddress,
        images: parsedData.images || [],
        notes: parsedData.notes || null,
        activeOrderId: state.activeOrderId,
        ...parsedData,
      },
      lastTransition: state.updatedAt,
    };
  }

  /**
   * Transition to a new state
   */
  async transition(conversationId, event, data = {}) {
    const current = await this.getCurrentState(conversationId);
    const transitions = STATE_TRANSITIONS[current.state] || {};
    const nextState = transitions[event];

    if (!nextState) {
      logger.warn(`Invalid transition: ${current.state} -> ${event}`);
      return {
        success: false,
        state: current.state,
        error: `Cannot transition from ${current.state} with event ${event}`,
      };
    }

    // Merge data
    const newData = {
      ...current.data,
      ...data,
      flowState: nextState,
      lastEvent: event,
      transitionTime: new Date().toISOString(),
    };

    // Update in database
    await prisma.conversationState.upsert({
      where: { conversationId },
      update: {
        orderItems: JSON.stringify(newData),
        orderStatus: this.mapStateToLegacy(nextState),
        cachedCustomerName: newData.customerName || null,
        cachedCustomerPhone: newData.customerPhone || null,
        cachedCustomerEmail: newData.customerEmail || null,
        cachedCustomerAddress: newData.customerAddress || null,
        activeOrderId: newData.activeOrderId || null,
        lastInteraction: new Date(),
      },
      create: {
        conversationId,
        companyId: data.companyId,
        userIdentifier: data.userIdentifier,
        channelType: data.channelType,
        orderItems: JSON.stringify(newData),
        orderStatus: this.mapStateToLegacy(nextState),
      },
    });

    logger.info(`State transition: ${current.state} -> ${nextState} (event: ${event})`);

    return {
      success: true,
      previousState: current.state,
      state: nextState,
      data: newData,
    };
  }

  /**
   * Map new state to legacy orderStatus for compatibility
   */
  mapStateToLegacy(state) {
    const mapping = {
      [ORDER_STATES.IDLE]: 'NONE',
      [ORDER_STATES.QUALIFY]: 'COLLECTING',
      [ORDER_STATES.COLLECT_DETAILS]: 'COLLECTING',
      [ORDER_STATES.SUMMARY]: 'PENDING_CONFIRMATION',
      [ORDER_STATES.CONFIRM]: 'CONFIRMED',
      [ORDER_STATES.ORDER_CREATED]: 'COMPLETED',
      [ORDER_STATES.POST_SALE]: 'COMPLETED',
      [ORDER_STATES.MODIFY]: 'COLLECTING',
      [ORDER_STATES.CANCEL]: 'NONE',
    };
    return mapping[state] || 'NONE';
  }

  /**
   * Detect intent from user message
   */
  detectIntent(message) {
    const lowerMessage = message.toLowerCase().trim();
    
    for (const [intent, patterns] of Object.entries(INTENT_PATTERNS)) {
      if (patterns.some(p => lowerMessage.includes(p.toLowerCase()))) {
        return intent;
      }
    }

    return 'unknown';
  }

  /**
   * Get required fields based on company type
   */
  getRequiredFields(companyType) {
    return REQUIRED_FIELDS[companyType] || REQUIRED_FIELDS[COMPANY_TYPES.STORE];
  }

  /**
   * Check if order data is complete
   */
  isOrderComplete(data, companyType) {
    const required = this.getRequiredFields(companyType);
    const missing = [];

    for (const field of required.essential) {
      if (!data[field] || (Array.isArray(data[field]) && data[field].length === 0)) {
        missing.push(field);
      }
    }

    // Validate phone format (Egyptian)
    if (data.phone && !/^01[0125][0-9]{8}$/.test(data.phone.replace(/\s/g, ''))) {
      missing.push('رقم هاتف صالح');
    }

    // Validate address has enough detail
    if (data.address && data.address.length < 10) {
      missing.push('عنوان تفصيلي');
    }

    return {
      isComplete: missing.length === 0,
      missing,
    };
  }

  /**
   * Determine the appropriate event based on current state and user message
   */
  async determineEvent(conversationId, message, companyType) {
    const current = await this.getCurrentState(conversationId);
    const intent = this.detectIntent(message);

    // Map intent to event based on current state
    switch (current.state) {
      case ORDER_STATES.IDLE:
        if (intent === 'newOrder' || intent === 'greeting') {
          return ORDER_EVENTS.START_ORDER;
        }
        break;

      case ORDER_STATES.QUALIFY:
      case ORDER_STATES.COLLECT_DETAILS:
        if (intent === 'decline') return ORDER_EVENTS.DECLINE;
        if (intent === 'newOrder') return ORDER_EVENTS.NEW_ORDER;
        
        // Check if we have enough data to show summary
        const { isComplete } = this.isOrderComplete(current.data, companyType);
        if (isComplete) {
          return ORDER_EVENTS.SHOW_SUMMARY;
        }
        return ORDER_EVENTS.PROVIDE_DETAILS;

      case ORDER_STATES.SUMMARY:
        if (intent === 'confirm') return ORDER_EVENTS.CONFIRM;
        if (intent === 'decline') return ORDER_EVENTS.DECLINE;
        if (intent === 'modify') return ORDER_EVENTS.MODIFY;
        break;

      case ORDER_STATES.CONFIRM:
        if (intent === 'modify') return ORDER_EVENTS.MODIFY;
        if (intent === 'decline') return ORDER_EVENTS.DECLINE;
        return ORDER_EVENTS.COMPLETE;

      case ORDER_STATES.ORDER_CREATED:
      case ORDER_STATES.POST_SALE:
        if (intent === 'newOrder') return ORDER_EVENTS.NEW_ORDER;
        if (intent === 'modify') return ORDER_EVENTS.MODIFY;
        if (intent === 'decline' || intent === 'askPrevious') {
          // Handle inquiry about previous order
          return null; // Let AI handle
        }
        break;

      case ORDER_STATES.MODIFY:
        if (intent === 'decline') return ORDER_EVENTS.CANCEL;
        return ORDER_EVENTS.PROVIDE_DETAILS;

      case ORDER_STATES.CANCEL:
        if (intent === 'confirm') return ORDER_EVENTS.CONFIRM;
        if (intent === 'decline') return ORDER_EVENTS.DECLINE;
        break;
    }

    return null; // Let AI handle if no clear event
  }

  /**
   * Reset state to idle
   */
  async reset(conversationId) {
    return this.transition(conversationId, ORDER_EVENTS.RESET);
  }

  /**
   * Get state-specific prompt instructions
   */
  getStatePromptInstructions(state, companyType) {
    const fieldMap = {
      phone: 'رقم الهاتف',
      address: 'العنوان',
      items: 'المنتجات',
      name: 'الاسم',
      email: 'البريد الإلكتروني',
      serviceType: 'نوع الخدمة',
      courseInterest: 'الكورس المطلوب',
      notes: 'ملاحظات',
    };

    const required = this.getRequiredFields(companyType);
    const requiredText = required.essential.map(f => fieldMap[f] || f).join('، ');

    const instructions = {
      [ORDER_STATES.IDLE]: `العميل في بداية المحادثة. رحب به واسأله كيف يمكنك مساعدته.`,
      
      [ORDER_STATES.QUALIFY]: `العميل يريد الطلب. تأكد من فهم ما يحتاجه بالضبط واسأله عن المنتج/الخدمة المطلوبة.`,
      
      [ORDER_STATES.COLLECT_DETAILS]: `اجمع البيانات المطلوبة للطلب: ${requiredText}.
اسأل بشكل ودود عن البيانات الناقصة واحدة تلو الأخرى.
لا تطلب كل البيانات في رسالة واحدة.`,
      
      [ORDER_STATES.SUMMARY]: `اعرض ملخص الطلب بشكل واضح واطلب التأكيد.
تأكد من ذكر جميع التفاصيل: المنتجات، الكميات، السعر، العنوان.
اسأل العميل: "هل البيانات صحيحة؟ اكتب 'تأكيد' لإتمام الطلب"`,
      
      [ORDER_STATES.CONFIRM]: `العميل أكد الطلب. أنشئ الطلب وأرسل رسالة تأكيد برقم الطلب.`,
      
      [ORDER_STATES.ORDER_CREATED]: `تم إنشاء الطلب بنجاح. شكر العميل واسأله إذا يحتاج أي شيء آخر.`,
      
      [ORDER_STATES.POST_SALE]: `تم إكمال الطلب. كن مستعداً لمساعدة العميل في طلب جديد أو استفسار.`,
      
      [ORDER_STATES.MODIFY]: `العميل يريد تعديل الطلب. اسأله ماذا يريد تغييره واعرض له التعديلات.`,
      
      [ORDER_STATES.CANCEL]: `العميل يريد إلغاء الطلب. تأكد من رغبته واشرح له كيفية الإلغاء.`,
    };

    return instructions[state] || '';
  }
}

// Export singleton instance
export const orderStateMachine = new OrderStateMachine();
export { OrderStateMachine };



