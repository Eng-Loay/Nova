/**
 * ===========================================
 * Utility Helper Functions
 * ===========================================
 */

import crypto from 'crypto';

/**
 * Generate a URL-friendly slug from a string
 */
export const generateSlug = (text) => {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .substring(0, 50) + '-' + crypto.randomBytes(4).toString('hex');
};

/**
 * Clean and validate subdomain
 * @param {string} subdomain - The subdomain to clean
 * @returns {string|null} - Cleaned subdomain or null if invalid
 */
export const cleanSubdomain = (subdomain) => {
  if (!subdomain) return null;
  
  // Convert to lowercase and trim
  let cleaned = subdomain.toLowerCase().trim();
  
  // Remove any invalid characters (only allow lowercase letters, numbers, and hyphens)
  cleaned = cleaned.replace(/[^a-z0-9-]/g, '');
  
  // Remove leading/trailing hyphens
  cleaned = cleaned.replace(/^-+|-+$/g, '');
  
  // Remove consecutive hyphens
  cleaned = cleaned.replace(/-+/g, '-');
  
  return cleaned || null;
};

/**
 * Validate subdomain format and check if it's reserved
 * @param {string} subdomain - The subdomain to validate
 * @returns {object} - { valid: boolean, error?: string }
 */
export const validateSubdomain = (subdomain) => {
  if (!subdomain) {
    return { valid: false, error: 'Subdomain is required' };
  }
  
  // Check length
  if (subdomain.length < 3) {
    return { valid: false, error: 'Subdomain must be at least 3 characters' };
  }
  
  if (subdomain.length > 63) {
    return { valid: false, error: 'Subdomain must be less than 63 characters' };
  }
  
  // Check format (only lowercase letters, numbers, and hyphens)
  if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/.test(subdomain)) {
    return { valid: false, error: 'Subdomain can only contain lowercase letters, numbers, and hyphens. Must start and end with a letter or number' };
  }
  
  // Reserved subdomains
  const reserved = [
    'www', 'api', 'admin', 'app', 'mail', 'ftp', 'localhost', 'test', 'staging',
    'dev', 'development', 'prod', 'production', 'blog', 'shop', 'store', 'dashboard',
    'login', 'signup', 'register', 'auth', 'account', 'profile', 'settings', 'config',
    'help', 'support', 'docs', 'documentation', 'status', 'monitor', 'analytics',
    'cdn', 'static', 'assets', 'images', 'img', 'media', 'files', 'upload', 'downloads',
    'secure', 'ssl', 'tls', 'vpn', 'proxy', 'gateway', 'webhook', 'callback',
    'oauth', 'sso', 'auth', 'token', 'refresh', 'logout', 'signout',
    'workflow', 'cp', 'cpanel', 'panel', 'control', 'manage', 'system', 'sys',
    'root', 'super', 'master', 'owner', 'main', 'primary', 'default', 'base',
    'anmka', 'anmika', 'chatbot', 'saas', 'platform', 'service', 'services'
  ];
  
  if (reserved.includes(subdomain.toLowerCase())) {
    return { valid: false, error: 'This subdomain is reserved and cannot be used' };
  }
  
  return { valid: true };
};

/**
 * Generate a random string
 */
export const generateRandomString = (length = 32) => {
  return crypto.randomBytes(length).toString('hex');
};

/**
 * Generate a secure webhook secret
 */
export const generateWebhookSecret = () => {
  return `whsec_${crypto.randomBytes(24).toString('base64url')}`;
};

/**
 * Parse pagination parameters
 */
export const parsePagination = (query) => {
  const page = Math.max(1, parseInt(query.page) || 1);
  // Allow up to 10000 items per page to support showing all products
  const limit = Math.min(10000, Math.max(1, parseInt(query.limit) || 20));
  const skip = (page - 1) * limit;
  
  return { page, limit, skip };
};

/**
 * Create pagination response
 */
export const paginatedResponse = (data, total, pagination) => {
  const { page, limit } = pagination;
  const totalPages = Math.ceil(total / limit);
  
  return {
    data,
    pagination: {
      page,
      limit,
      total,
      totalPages,
      hasNext: page < totalPages,
      hasPrev: page > 1,
    },
  };
};

/**
 * Clean and format phone number
 */
export const formatPhoneNumber = (phone) => {
  if (!phone) return null;
  return phone.replace(/[^\d+]/g, '');
};

/**
 * Truncate text with ellipsis
 */
export const truncateText = (text, maxLength = 100) => {
  if (!text || text.length <= maxLength) return text;
  return text.substring(0, maxLength - 3) + '...';
};

/**
 * Calculate response time
 */
export const calculateResponseTime = (startTime) => {
  return Date.now() - startTime;
};

/**
 * Deep clone an object
 */
export const deepClone = (obj) => {
  return JSON.parse(JSON.stringify(obj));
};

/**
 * Remove sensitive fields from object
 */
export const sanitizeUser = (user) => {
  if (!user) return null;
  
  const { password, refreshTokens, ...sanitized } = user;
  return sanitized;
};

/**
 * Check if string is valid UUID
 */
export const isValidUUID = (str) => {
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  return uuidRegex.test(str);
};

/**
 * Delay execution
 */
export const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

/**
 * Retry function with exponential backoff
 */
export const retry = async (fn, maxRetries = 3, baseDelay = 1000) => {
  for (let i = 0; i < maxRetries; i++) {
    try {
      return await fn();
    } catch (error) {
      if (i === maxRetries - 1) throw error;
      await delay(baseDelay * Math.pow(2, i));
    }
  }
};

/**
 * Format date for display
 */
export const formatDate = (date) => {
  return new Date(date).toISOString();
};

/**
 * Get file extension from filename
 */
export const getFileExtension = (filename) => {
  return filename.slice(((filename.lastIndexOf('.') - 1) >>> 0) + 2);
};

/**
 * Validate file type
 */
export const isValidImageType = (mimetype) => {
  const validTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
  return validTypes.includes(mimetype);
};








