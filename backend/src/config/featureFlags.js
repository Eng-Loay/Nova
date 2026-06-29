/**
 * ===========================================
 * Feature Flags Configuration
 * ===========================================
 * Controls gradual rollout of new features
 * Can be extended to use database or external service
 */

import { logger } from './logger.js';

// Feature flag definitions
const FEATURES = {
  // New AI orchestrator (replaces monolithic ai.service.js)
  USE_AI_ORCHESTRATOR: {
    name: 'use_ai_orchestrator',
    description: 'Use new modular AI orchestrator instead of legacy ai.service',
    defaultValue: false,
    rolloutPercentage: 0, // Start with 0%, gradually increase
  },

  // State machine for order flow
  USE_ORDER_STATE_MACHINE: {
    name: 'use_order_state_machine',
    description: 'Use explicit state machine for order flow',
    defaultValue: false,
    rolloutPercentage: 0,
  },

  // New modular order handler
  ENABLE_NEW_ORDER_FLOW: {
    name: 'enable_new_order_flow',
    description: 'Use new modular createOrderHandler for order creation',
    defaultValue: true, // Enabled by default for testing
    rolloutPercentage: 100, // 100% rollout
  },

  // New channel adapters
  USE_CHANNEL_ADAPTERS: {
    name: 'use_channel_adapters',
    description: 'Use new unified channel adapters',
    defaultValue: false,
    rolloutPercentage: 0,
  },

  // Smart returning customer detection
  SMART_RETURNING_CUSTOMER: {
    name: 'smart_returning_customer',
    description: 'Ask returning customers if new order or follow-up',
    defaultValue: true,
    rolloutPercentage: 100,
  },

  // Token optimization
  TOKEN_OPTIMIZATION: {
    name: 'token_optimization',
    description: 'Apply strict token limits and history trimming',
    defaultValue: true,
    rolloutPercentage: 100,
  },

  // Company-type specific prompts
  COMPANY_TYPE_PROMPTS: {
    name: 'company_type_prompts',
    description: 'Use company-type specific system prompts',
    defaultValue: true,
    rolloutPercentage: 100,
  },
};

// In-memory overrides (can be set via API or database)
const overrides = new Map();

/**
 * Check if a feature is enabled for a given company
 */
export function isFeatureEnabled(featureName, companyId = null) {
  const feature = FEATURES[featureName];
  
  if (!feature) {
    logger.warn(`Unknown feature flag: ${featureName}`);
    return false;
  }

  // Check for company-specific override
  const overrideKey = companyId ? `${featureName}:${companyId}` : featureName;
  if (overrides.has(overrideKey)) {
    return overrides.get(overrideKey);
  }

  // Check rollout percentage
  if (feature.rolloutPercentage === 100) {
    return true;
  }

  if (feature.rolloutPercentage === 0) {
    return false;
  }

  // Random rollout based on percentage
  if (companyId) {
    // Use deterministic hash for consistent rollout per company
    const hash = simpleHash(companyId);
    return (hash % 100) < feature.rolloutPercentage;
  }

  return Math.random() * 100 < feature.rolloutPercentage;
}

/**
 * Set a feature override
 */
export function setFeatureOverride(featureName, enabled, companyId = null) {
  const key = companyId ? `${featureName}:${companyId}` : featureName;
  overrides.set(key, enabled);
  logger.info(`Feature flag override set: ${key} = ${enabled}`);
}

/**
 * Clear a feature override
 */
export function clearFeatureOverride(featureName, companyId = null) {
  const key = companyId ? `${featureName}:${companyId}` : featureName;
  overrides.delete(key);
  logger.info(`Feature flag override cleared: ${key}`);
}

/**
 * Get all feature flags status
 */
export function getFeatureStatus(companyId = null) {
  const status = {};
  
  for (const [key, feature] of Object.entries(FEATURES)) {
    status[key] = {
      ...feature,
      enabled: isFeatureEnabled(key, companyId),
    };
  }
  
  return status;
}

/**
 * Update rollout percentage for a feature
 */
export function updateRolloutPercentage(featureName, percentage) {
  const feature = FEATURES[featureName];
  
  if (!feature) {
    logger.warn(`Unknown feature flag: ${featureName}`);
    return false;
  }

  if (percentage < 0 || percentage > 100) {
    logger.warn(`Invalid rollout percentage: ${percentage}`);
    return false;
  }

  feature.rolloutPercentage = percentage;
  logger.info(`Feature ${featureName} rollout updated to ${percentage}%`);
  return true;
}

/**
 * Simple hash function for deterministic rollout
 */
function simpleHash(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash; // Convert to 32bit integer
  }
  return Math.abs(hash);
}

// Export feature names for easy access
export const FEATURE_FLAGS = Object.keys(FEATURES).reduce((acc, key) => {
  acc[key] = key;
  return acc;
}, {});

export { FEATURES };

