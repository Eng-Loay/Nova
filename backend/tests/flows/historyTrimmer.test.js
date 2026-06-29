/**
 * ===========================================
 * History Trimmer Tests
 * ===========================================
 * Tests for conversation history trimming and token management
 */

import { describe, it, expect } from 'vitest';
import {
  estimateTokens,
  trimToTokens,
  trimHistory,
  buildOptimizedMessages,
  DEFAULT_LIMITS,
} from '../../src/utils/historyTrimmer.js';

describe('Token Estimation', () => {
  describe('estimateTokens', () => {
    it('should return 0 for empty text', () => {
      expect(estimateTokens('')).toBe(0);
      expect(estimateTokens(null)).toBe(0);
      expect(estimateTokens(undefined)).toBe(0);
    });

    it('should estimate tokens correctly', () => {
      // ~2.5 chars per token
      const shortText = 'Hello'; // 5 chars = 2 tokens
      expect(estimateTokens(shortText)).toBe(2);

      const longerText = 'مرحباً بك في خدمتنا'; // ~20 chars = 8 tokens
      expect(estimateTokens(longerText)).toBeGreaterThan(5);
    });
  });

  describe('trimToTokens', () => {
    it('should not trim short text', () => {
      const text = 'Short text';
      expect(trimToTokens(text, 100)).toBe(text);
    });

    it('should trim long text and add ellipsis', () => {
      const longText = 'A'.repeat(500); // 500 chars
      const trimmed = trimToTokens(longText, 10); // 10 tokens = ~25 chars
      
      expect(trimmed.length).toBeLessThan(longText.length);
      expect(trimmed).toContain('...');
    });

    it('should return empty string for empty input', () => {
      expect(trimToTokens('', 100)).toBe('');
    });
  });
});

describe('History Trimming', () => {
  describe('trimHistory', () => {
    const createMessage = (role, content) => ({ role, content });

    it('should return empty array for empty input', () => {
      expect(trimHistory([])).toEqual([]);
      expect(trimHistory(null)).toEqual([]);
    });

    it('should keep recent messages within token limit', () => {
      const messages = [
        createMessage('user', 'Message 1'),
        createMessage('assistant', 'Response 1'),
        createMessage('user', 'Message 2'),
        createMessage('assistant', 'Response 2'),
        createMessage('user', 'Message 3'),
        createMessage('assistant', 'Response 3'),
      ];

      const trimmed = trimHistory(messages, { maxMessages: 4 });
      
      expect(trimmed.length).toBeLessThanOrEqual(4);
      // Should include most recent messages
      expect(trimmed[trimmed.length - 1].content).toBe('Response 3');
    });

    it('should separate system messages', () => {
      const messages = [
        createMessage('system', 'System prompt'),
        createMessage('user', 'User message'),
        createMessage('assistant', 'Assistant response'),
      ];

      const trimmed = trimHistory(messages, { keepSystemPrompt: true });
      
      expect(trimmed[0].role).toBe('system');
    });

    it('should respect maxTokens limit', () => {
      const longMessage = 'A'.repeat(1000);
      const messages = [
        createMessage('user', longMessage),
        createMessage('assistant', longMessage),
        createMessage('user', 'Short'),
        createMessage('assistant', 'Response'),
      ];

      const trimmed = trimHistory(messages, { maxTokens: 100 });
      
      // Should not include all messages due to token limit
      expect(trimmed.length).toBeLessThan(messages.length);
    });
  });

  describe('buildOptimizedMessages', () => {
    it('should include system prompt, history, and user message', () => {
      const { messages } = buildOptimizedMessages({
        systemPrompt: 'You are a helpful assistant.',
        conversationHistory: [
          { role: 'user', content: 'Hello' },
          { role: 'assistant', content: 'Hi there!' },
        ],
        userMessage: 'How are you?',
      });

      expect(messages[0].role).toBe('system');
      expect(messages[messages.length - 1].role).toBe('user');
      expect(messages[messages.length - 1].content).toBe('How are you?');
    });

    it('should respect total token budget', () => {
      const longSystemPrompt = 'A'.repeat(3000);
      const { messages, estimatedInputTokens } = buildOptimizedMessages({
        systemPrompt: longSystemPrompt,
        conversationHistory: [],
        userMessage: 'Short message',
        limits: { ...DEFAULT_LIMITS, totalBudget: 1000 },
      });

      // System prompt should be trimmed
      expect(messages[0].content.length).toBeLessThan(longSystemPrompt.length);
    });

    it('should return estimated tokens', () => {
      const { estimatedInputTokens, maxOutputTokens } = buildOptimizedMessages({
        systemPrompt: 'System prompt',
        conversationHistory: [],
        userMessage: 'Hello',
      });

      expect(estimatedInputTokens).toBeGreaterThan(0);
      expect(maxOutputTokens).toBeGreaterThan(0);
    });
  });
});

describe('DEFAULT_LIMITS', () => {
  it('should have all required properties', () => {
    expect(DEFAULT_LIMITS.maxHistoryMessages).toBeDefined();
    expect(DEFAULT_LIMITS.maxHistoryTokens).toBeDefined();
    expect(DEFAULT_LIMITS.maxInputTokens).toBeDefined();
    expect(DEFAULT_LIMITS.maxOutputTokens).toBeDefined();
    expect(DEFAULT_LIMITS.totalBudget).toBeDefined();
  });

  it('should have reasonable values', () => {
    expect(DEFAULT_LIMITS.totalBudget).toBeLessThanOrEqual(4000);
    expect(DEFAULT_LIMITS.maxOutputTokens).toBeLessThanOrEqual(1000);
  });
});



