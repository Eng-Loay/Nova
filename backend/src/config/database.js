/**
 * ===========================================
 * Database Configuration - Prisma Client with Auto-Reconnect
 * ===========================================
 */

import { PrismaClient } from '@prisma/client';
import { logger } from './logger.js';

// Connection pool settings for better reliability
const prisma = new PrismaClient({
  log: [
    { level: 'warn', emit: 'event' },
    { level: 'error', emit: 'event' },
    ...(process.env.NODE_ENV === 'development' 
      ? [{ level: 'query', emit: 'event' }] 
      : []
    ),
  ],
  // Enhanced connection settings
  datasources: {
    db: {
      url: process.env.DATABASE_URL,
    },
  },
});

// Connection state tracking
let isConnected = false;
let reconnectAttempts = 0;
const MAX_RECONNECT_ATTEMPTS = 5;
const RECONNECT_DELAY = 2000; // 2 seconds

// Log database events
prisma.$on('warn', (e) => {
  logger.warn('Prisma Warning:', e.message);
});

prisma.$on('error', (e) => {
  logger.error('Prisma Error:', e.message);
  isConnected = false;
});

if (process.env.NODE_ENV === 'development') {
  prisma.$on('query', (e) => {
    logger.debug(`Query: ${e.query}`);
    logger.debug(`Duration: ${e.duration}ms`);
  });
}

/**
 * Test database connection
 */
async function testConnection() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    isConnected = true;
    reconnectAttempts = 0;
    logger.info('✅ Database connection established');
    return true;
  } catch (error) {
    isConnected = false;
    logger.error('❌ Database connection failed:', error.message);
    return false;
  }
}

/**
 * Reconnect to database with exponential backoff
 */
async function reconnect() {
  if (reconnectAttempts >= MAX_RECONNECT_ATTEMPTS) {
    logger.error(`Max reconnection attempts (${MAX_RECONNECT_ATTEMPTS}) reached. Giving up.`);
    return false;
  }

  reconnectAttempts++;
  const delay = RECONNECT_DELAY * Math.pow(2, reconnectAttempts - 1); // Exponential backoff
  
  logger.warn(`Attempting to reconnect to database (attempt ${reconnectAttempts}/${MAX_RECONNECT_ATTEMPTS})...`);
  
  await new Promise(resolve => setTimeout(resolve, delay));
  
  try {
    await prisma.$disconnect();
    await prisma.$connect();
    const connected = await testConnection();
    
    if (connected) {
      logger.info('✅ Database reconnection successful');
      return true;
    }
  } catch (error) {
    logger.error('❌ Reconnection attempt failed:', error.message);
  }
  
  return false;
}

/**
 * Execute database query with automatic retry on connection failure
 * @param {Function} operation - Prisma operation to execute
 * @param {number} maxRetries - Maximum number of retry attempts
 * @returns {Promise} Operation result
 */
async function executeWithRetry(operation, maxRetries = 3) {
  let lastError;
  
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      // Test connection before operation
      if (!isConnected) {
        await testConnection();
      }
      
      // Execute the operation
      const result = await operation();
      isConnected = true;
      return result;
      
    } catch (error) {
      lastError = error;
      const errorMessage = error.message || '';
      
      // Check if it's a connection error
      const isConnectionError = 
        errorMessage.includes('Server has closed the connection') ||
        errorMessage.includes("Can't reach database server") ||
        errorMessage.includes('Connection terminated') ||
        errorMessage.includes('Connection lost') ||
        errorMessage.includes('ECONNREFUSED') ||
        errorMessage.includes('ETIMEDOUT');
      
      if (isConnectionError) {
        logger.warn(`Database connection error (attempt ${attempt}/${maxRetries}):`, errorMessage);
        isConnected = false;
        
        if (attempt < maxRetries) {
          // Try to reconnect
          const reconnected = await reconnect();
          if (!reconnected) {
            // If reconnection failed, wait a bit before next retry
            await new Promise(resolve => setTimeout(resolve, 1000 * attempt));
          }
        }
      } else {
        // Not a connection error, throw immediately
        throw error;
      }
    }
  }
  
  // All retries failed
  logger.error(`Operation failed after ${maxRetries} attempts:`, lastError.message);
  throw lastError;
}

// Initial connection test
testConnection().catch(err => {
  logger.error('Initial database connection test failed:', err.message);
});

// Graceful shutdown - run once only (beforeExit can fire repeatedly / multiple listeners)
process.on('beforeExit', async () => {
  if (process.__prismaDisconnectDone) return;
  process.__prismaDisconnectDone = true;
  logger.info('Disconnecting from database...');
  await prisma.$disconnect();
});

export { prisma, executeWithRetry, testConnection };

