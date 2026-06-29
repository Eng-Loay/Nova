/**
 * ===========================================
 * History Trimmer Utility
 * ===========================================
 * Manages conversation history to stay within
 * token limits while preserving context
 */

import { logger } from '../config/logger.js';

// Token estimation constants
const CHARS_PER_TOKEN = 2.5; // Average for Arabic/mixed text

// Default limits
const DEFAULT_LIMITS = {
  maxHistoryMessages: 20,       // Max messages to include (realistic context limit)
  maxHistoryTokens: 1500,       // Max tokens for history
  maxInputTokens: 500,          // Max tokens per user message
  maxOutputTokens: 800,         // Max tokens for response
  reservedSystemTokens: 500,    // Reserved for system prompt
  totalBudget: 2500,            // Total token budget per request
};

/**
 * Estimate token count for text
 */
export function estimateTokens(text) {
  if (!text) return 0;
  return Math.ceil(text.length / CHARS_PER_TOKEN);
}

/**
 * Trim text to approximate token limit
 */
export function trimToTokens(text, maxTokens) {
  if (!text) return '';
  
  const estimatedTokens = estimateTokens(text);
  if (estimatedTokens <= maxTokens) {
    return text;
  }

  const charLimit = Math.floor(maxTokens * CHARS_PER_TOKEN);
  return text.substring(0, charLimit) + '...';
}

/**
 * Trim conversation history to fit within token budget
 * Prioritizes recent messages while preserving context
 */
export function trimHistory(messages, options = {}) {
  const {
    maxMessages = DEFAULT_LIMITS.maxHistoryMessages,
    maxTokens = DEFAULT_LIMITS.maxHistoryTokens,
    keepSystemPrompt = true,
    keepFirstUserMessage = true,
  } = options;

  if (!messages || messages.length === 0) {
    return [];
  }

  // Separate system messages from conversation
  const systemMessages = messages.filter(m => m.role === 'system');
  const conversationMessages = messages.filter(m => m.role !== 'system');

  // Start with recent messages
  let trimmedConversation = [];
  let currentTokens = 0;

  // Add messages from most recent, stopping when limit reached
  for (let i = conversationMessages.length - 1; i >= 0; i--) {
    const msg = conversationMessages[i];
    const msgTokens = estimateTokens(msg.content);

    if (currentTokens + msgTokens > maxTokens && trimmedConversation.length >= 2) {
      break;
    }

    if (trimmedConversation.length >= maxMessages) {
      break;
    }

    trimmedConversation.unshift(msg);
    currentTokens += msgTokens;
  }

  // Optionally keep first user message for context
  if (keepFirstUserMessage && conversationMessages.length > 0) {
    const firstUserMsg = conversationMessages.find(m => m.role === 'user');
    if (firstUserMsg && !trimmedConversation.includes(firstUserMsg)) {
      // Check if we can fit it
      const firstMsgTokens = estimateTokens(firstUserMsg.content);
      if (currentTokens + firstMsgTokens <= maxTokens * 1.2) {
        trimmedConversation.unshift(firstUserMsg);
      }
    }
  }

  // Combine with system messages
  let result = [];
  if (keepSystemPrompt) {
    result = [...systemMessages, ...trimmedConversation];
  } else {
    result = trimmedConversation;
  }

  logger.debug(`History trimmed: ${messages.length} -> ${result.length} messages, ~${currentTokens} tokens`);

  return result;
}

/**
 * Build optimized message array for OpenAI
 */
export function buildOptimizedMessages({
  systemPrompt,
  conversationHistory = [],
  userMessage,
  limits = DEFAULT_LIMITS,
}) {
  const messages = [];

  // 1. Add system prompt (trimmed if needed)
  const trimmedSystem = trimToTokens(systemPrompt, limits.reservedSystemTokens);
  messages.push({ role: 'system', content: trimmedSystem });

  // 2. Calculate remaining budget
  const systemTokens = estimateTokens(trimmedSystem);
  const userTokens = estimateTokens(userMessage);
  const remainingBudget = limits.totalBudget - systemTokens - userTokens - limits.maxOutputTokens;

  // 3. Add trimmed history
  const trimmedHistory = trimHistory(conversationHistory, {
    maxTokens: Math.max(remainingBudget, 500),
    maxMessages: limits.maxHistoryMessages,
    keepSystemPrompt: false,
    keepFirstUserMessage: true,
  });

  messages.push(...trimmedHistory);

  // 4. Add current user message (trimmed if needed)
  const trimmedUserMessage = trimToTokens(userMessage, limits.maxInputTokens);
  messages.push({ role: 'user', content: trimmedUserMessage });

  // Log token usage
  const totalEstimatedTokens = messages.reduce(
    (sum, m) => sum + estimateTokens(m.content),
    0
  );

  logger.info(`Message array built: ${messages.length} messages, ~${totalEstimatedTokens} estimated tokens`);

  return {
    messages,
    estimatedInputTokens: totalEstimatedTokens,
    maxOutputTokens: limits.maxOutputTokens,
  };
}

/**
 * Summarize old conversation for context
 * Creates a brief summary to replace old messages
 */
export function summarizeOldMessages(messages) {
  if (messages.length === 0) return null;

  const userMessages = messages.filter(m => m.role === 'user');
  const assistantMessages = messages.filter(m => m.role === 'assistant');

  // Extract key info
  const topics = new Set();
  const customerInfo = {};

  for (const msg of userMessages) {
    const content = msg.content.toLowerCase();
    
    // Detect products mentioned
    if (content.includes('منتج') || content.includes('سعر')) {
      topics.add('استفسار عن منتجات');
    }
    
    // Detect phone
    const phoneMatch = content.match(/01[0125][0-9]{8}/);
    if (phoneMatch) {
      customerInfo.phone = phoneMatch[0];
    }
    
    // Detect address indicators
    if (content.includes('شارع') || content.includes('منطقة') || content.includes('مدينة')) {
      topics.add('ذكر عنوان');
    }
  }

  if (topics.size === 0 && Object.keys(customerInfo).length === 0) {
    return null;
  }

  let summary = '[ملخص المحادثة السابقة: ';
  if (topics.size > 0) {
    summary += Array.from(topics).join('، ');
  }
  if (customerInfo.phone) {
    summary += `. الهاتف: ${customerInfo.phone}`;
  }
  summary += ']';

  return {
    role: 'system',
    content: summary,
  };
}

/**
 * Get message window with smart trimming
 * Returns most relevant messages within token budget
 */
export function getMessageWindow({
  conversationId,
  messages,
  currentMessage,
  targetTokens = 1500,
}) {
  // Start with current message
  const window = [];
  let currentTokens = estimateTokens(currentMessage);

  // Add recent messages
  for (let i = messages.length - 1; i >= 0; i--) {
    const msg = messages[i];
    const msgTokens = estimateTokens(msg.content);

    if (currentTokens + msgTokens > targetTokens) {
      // Check if we have minimum context
      if (window.length >= 4) break;
    }

    window.unshift(msg);
    currentTokens += msgTokens;
  }

  return {
    messages: window,
    estimatedTokens: currentTokens,
    truncated: messages.length > window.length,
  };
}

export { DEFAULT_LIMITS };



