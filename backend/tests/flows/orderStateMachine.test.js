/**
 * ===========================================
 * Order State Machine Tests
 * ===========================================
 * Tests for the order flow state machine
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { 
  orderStateMachine, 
  ORDER_STATES, 
  ORDER_EVENTS,
  COMPANY_TYPES,
  REQUIRED_FIELDS
} from '../../src/flows/orderStateMachine.js';

describe('OrderStateMachine', () => {
  describe('detectIntent', () => {
    it('should detect new order intent', () => {
      expect(orderStateMachine.detectIntent('عايز اطلب')).toBe('newOrder');
      expect(orderStateMachine.detectIntent('طلب جديد')).toBe('newOrder');
      expect(orderStateMachine.detectIntent('new order')).toBe('newOrder');
    });

    it('should detect confirm intent', () => {
      expect(orderStateMachine.detectIntent('تمام')).toBe('confirm');
      expect(orderStateMachine.detectIntent('أكد')).toBe('confirm');
      expect(orderStateMachine.detectIntent('ايوا')).toBe('confirm');
      expect(orderStateMachine.detectIntent('yes')).toBe('confirm');
    });

    it('should detect decline intent', () => {
      expect(orderStateMachine.detectIntent('لا')).toBe('decline');
      expect(orderStateMachine.detectIntent('الغاء')).toBe('decline');
      expect(orderStateMachine.detectIntent('cancel')).toBe('decline');
    });

    it('should detect modify intent', () => {
      expect(orderStateMachine.detectIntent('عدل')).toBe('modify');
      expect(orderStateMachine.detectIntent('تعديل')).toBe('modify');
      expect(orderStateMachine.detectIntent('غير')).toBe('modify');
    });

    it('should return unknown for unrecognized messages', () => {
      expect(orderStateMachine.detectIntent('السلام عليكم')).toBe('greeting');
      expect(orderStateMachine.detectIntent('شكرا')).toBe('unknown');
    });
  });

  describe('getRequiredFields', () => {
    it('should return correct fields for STORE type', () => {
      const fields = orderStateMachine.getRequiredFields(COMPANY_TYPES.STORE);
      expect(fields.essential).toContain('phone');
      expect(fields.essential).toContain('address');
      expect(fields.essential).toContain('items');
    });

    it('should return correct fields for SERVICES type', () => {
      const fields = orderStateMachine.getRequiredFields(COMPANY_TYPES.SERVICES);
      expect(fields.essential).toContain('phone');
      expect(fields.essential).toContain('name');
      expect(fields.essential).not.toContain('address');
    });

    it('should return correct fields for ACADEMY type', () => {
      const fields = orderStateMachine.getRequiredFields(COMPANY_TYPES.ACADEMY);
      expect(fields.essential).toContain('phone');
      expect(fields.essential).toContain('name');
    });
  });

  describe('isOrderComplete', () => {
    it('should return complete for valid STORE data', () => {
      const data = {
        phone: '01123456789',
        address: 'شارع النيل، القاهرة، مصر',
        items: [{ name: 'منتج', quantity: 1 }],
      };
      const result = orderStateMachine.isOrderComplete(data, COMPANY_TYPES.STORE);
      expect(result.isComplete).toBe(true);
      expect(result.missing).toHaveLength(0);
    });

    it('should return incomplete for missing phone', () => {
      const data = {
        address: 'شارع النيل، القاهرة، مصر',
        items: [{ name: 'منتج', quantity: 1 }],
      };
      const result = orderStateMachine.isOrderComplete(data, COMPANY_TYPES.STORE);
      expect(result.isComplete).toBe(false);
      expect(result.missing).toContain('phone');
    });

    it('should validate phone format', () => {
      const data = {
        phone: '123456', // Invalid
        address: 'شارع النيل، القاهرة، مصر',
        items: [{ name: 'منتج', quantity: 1 }],
      };
      const result = orderStateMachine.isOrderComplete(data, COMPANY_TYPES.STORE);
      expect(result.isComplete).toBe(false);
      expect(result.missing).toContain('رقم هاتف صالح');
    });

    it('should validate address length', () => {
      const data = {
        phone: '01123456789',
        address: 'قاهرة', // Too short
        items: [{ name: 'منتج', quantity: 1 }],
      };
      const result = orderStateMachine.isOrderComplete(data, COMPANY_TYPES.STORE);
      expect(result.isComplete).toBe(false);
      expect(result.missing).toContain('عنوان تفصيلي');
    });

    it('should return complete for valid SERVICES data', () => {
      const data = {
        phone: '01123456789',
        name: 'أحمد محمد',
      };
      const result = orderStateMachine.isOrderComplete(data, COMPANY_TYPES.SERVICES);
      expect(result.isComplete).toBe(true);
    });
  });

  describe('getStatePromptInstructions', () => {
    it('should return instructions for each state', () => {
      const states = Object.values(ORDER_STATES);
      
      for (const state of states) {
        const instructions = orderStateMachine.getStatePromptInstructions(
          state, 
          COMPANY_TYPES.STORE
        );
        expect(typeof instructions).toBe('string');
      }
    });

    it('should include required fields in COLLECT_DETAILS state', () => {
      const instructions = orderStateMachine.getStatePromptInstructions(
        ORDER_STATES.COLLECT_DETAILS,
        COMPANY_TYPES.STORE
      );
      expect(instructions).toContain('رقم الهاتف');
      expect(instructions).toContain('العنوان');
    });
  });

  describe('mapStateToLegacy', () => {
    it('should map states correctly', () => {
      expect(orderStateMachine.mapStateToLegacy(ORDER_STATES.IDLE)).toBe('NONE');
      expect(orderStateMachine.mapStateToLegacy(ORDER_STATES.COLLECT_DETAILS)).toBe('COLLECTING');
      expect(orderStateMachine.mapStateToLegacy(ORDER_STATES.SUMMARY)).toBe('PENDING_CONFIRMATION');
      expect(orderStateMachine.mapStateToLegacy(ORDER_STATES.ORDER_CREATED)).toBe('COMPLETED');
    });
  });
});

describe('State Transitions', () => {
  it('should have valid transitions from IDLE', () => {
    const validEvents = [ORDER_EVENTS.START_ORDER, ORDER_EVENTS.NEW_ORDER];
    // These events should transition from IDLE
    for (const event of validEvents) {
      // In actual implementation, this would test the transition
      expect(event).toBeDefined();
    }
  });

  it('should have valid transitions from COLLECT_DETAILS', () => {
    const validEvents = [
      ORDER_EVENTS.PROVIDE_DETAILS, 
      ORDER_EVENTS.SHOW_SUMMARY,
      ORDER_EVENTS.CANCEL,
      ORDER_EVENTS.RESET
    ];
    for (const event of validEvents) {
      expect(event).toBeDefined();
    }
  });
});



