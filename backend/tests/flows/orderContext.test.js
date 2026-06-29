/**
 * ===========================================
 * Order Context Service Tests
 * ===========================================
 * Tests for order context detection and management
 */

import { describe, it, expect } from 'vitest';
import { orderContextService } from '../../src/flows/order/orderContext.service.js';

describe('OrderContextService', () => {
  describe('parseOrderChoice', () => {
    it('should detect new order choice', () => {
      expect(orderContextService.parseOrderChoice('جديد')).toBe('new');
      expect(orderContextService.parseOrderChoice('طلب جديد')).toBe('new');
      expect(orderContextService.parseOrderChoice('new')).toBe('new');
      expect(orderContextService.parseOrderChoice('2')).toBe('new');
    });

    it('should detect continue choice', () => {
      expect(orderContextService.parseOrderChoice('متابعة')).toBe('continue');
      expect(orderContextService.parseOrderChoice('استكمال')).toBe('continue');
      expect(orderContextService.parseOrderChoice('continue')).toBe('continue');
      expect(orderContextService.parseOrderChoice('1')).toBe('continue');
    });

    it('should detect modify choice', () => {
      expect(orderContextService.parseOrderChoice('تعديل')).toBe('modify');
      expect(orderContextService.parseOrderChoice('عدل')).toBe('modify');
      expect(orderContextService.parseOrderChoice('modify')).toBe('modify');
    });

    it('should return null for unrecognized choices', () => {
      expect(orderContextService.parseOrderChoice('شكرا')).toBeNull();
      expect(orderContextService.parseOrderChoice('السلام')).toBeNull();
    });
  });

  describe('isRecentEnough', () => {
    it('should return true for orders within 24 hours', () => {
      const recentDate = new Date(Date.now() - 12 * 60 * 60 * 1000); // 12 hours ago
      expect(orderContextService.isRecentEnough(recentDate)).toBe(true);
    });

    it('should return false for orders older than 24 hours', () => {
      const oldDate = new Date(Date.now() - 30 * 60 * 60 * 1000); // 30 hours ago
      expect(orderContextService.isRecentEnough(oldDate)).toBe(false);
    });
  });

  describe('getReturningCustomerMessage', () => {
    it('should generate Arabic message', () => {
      const order = {
        orderNumber: 'ORD-123',
        items: JSON.stringify([{ name: 'منتج تجريبي' }]),
      };
      
      const message = orderContextService.getReturningCustomerMessage(order, 'ar');
      
      expect(message).toContain('أهلاً بيك تاني');
      expect(message).toContain('ORD-123');
      expect(message).toContain('طلب جديد');
    });

    it('should generate English message', () => {
      const order = {
        orderNumber: 'ORD-123',
        items: JSON.stringify([{ name: 'Test Product' }]),
      };
      
      const message = orderContextService.getReturningCustomerMessage(order, 'en');
      
      expect(message).toContain('Welcome back');
      expect(message).toContain('ORD-123');
      expect(message).toContain('new order');
    });
  });

  describe('getPendingOrderMessage', () => {
    it('should include order number and items', () => {
      const order = {
        orderNumber: 'ORD-456',
        items: JSON.stringify([
          { name: 'منتج 1' },
          { name: 'منتج 2' },
        ]),
      };
      
      const message = orderContextService.getPendingOrderMessage(order, 'ar');
      
      expect(message).toContain('ORD-456');
      expect(message).toContain('منتج 1');
      expect(message).toContain('متابعة');
      expect(message).toContain('جديد');
    });
  });

  describe('extractFavoriteItems', () => {
    it('should extract and count items correctly', () => {
      const orders = [
        { items: JSON.stringify([{ name: 'تيشيرت', quantity: 2 }]) },
        { items: JSON.stringify([{ name: 'تيشيرت', quantity: 1 }, { name: 'بنطلون', quantity: 1 }]) },
        { items: JSON.stringify([{ name: 'تيشيرت', quantity: 3 }]) },
      ];
      
      const favorites = orderContextService.extractFavoriteItems(orders);
      
      expect(favorites[0].name).toBe('تيشيرت');
      expect(favorites[0].count).toBe(6); // 2 + 1 + 3
    });

    it('should return top 3 items only', () => {
      const orders = [
        { items: JSON.stringify([
          { name: 'a', quantity: 5 },
          { name: 'b', quantity: 4 },
          { name: 'c', quantity: 3 },
          { name: 'd', quantity: 2 },
        ]) },
      ];
      
      const favorites = orderContextService.extractFavoriteItems(orders);
      
      expect(favorites).toHaveLength(3);
      expect(favorites[0].name).toBe('a');
      expect(favorites[1].name).toBe('b');
      expect(favorites[2].name).toBe('c');
    });
  });
});



