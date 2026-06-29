/**
 * ===========================================
 * WhatsApp Integration Service
 * ===========================================
 * Uses whatsapp-web.js for WhatsApp Web integration
 */

import pkg from 'whatsapp-web.js';
const { Client, LocalAuth } = pkg;
import qrcode from 'qrcode-terminal';
import path from 'path';
import fs from 'fs';
import { prisma, executeWithRetry } from '../config/database.js';
import { logger } from '../config/logger.js';
import { aiService } from './ai.service.js';
import { mediaProcessorService } from './media-processor.service.js';
import { conversationStateManager, ORDER_FLOW_STATUS } from './conversationState.service.js';
import { messageDeliveryService, DELIVERY_STATUS, MESSAGE_TYPE } from './messageDelivery.service.js';
import { CHANNEL_STATUS, CHANNEL_TYPES } from '../config/constants.js';

class WhatsAppService {
  constructor() {
    this.clients = new Map(); // Store WhatsApp clients per company
    this.qrCodes = new Map(); // Store QR codes for pending connections
    this.clientMetadata = new Map(); // Store metadata (lastActivity, timeout timers, etc.)
    this.initializingClients = new Map(); // Store promises for clients being initialized (prevent race conditions)
    this.io = null;
    
    // Message deduplication cache - prevents processing same message twice
    this.processedMessages = new Map();
    this.MESSAGE_CACHE_TTL = 5 * 60 * 1000; // 5 minutes TTL
    this.MESSAGE_CACHE_MAX_SIZE = 1000; // Max cached messages
    
    // Configuration for timeout (inactive period before auto-close in milliseconds)
    // Default: 24 hours - health check resets this every 30s when connected, so we only close if really idle/broken
    this.inactivityTimeout = parseInt(process.env.WHATSAPP_INACTIVITY_TIMEOUT) || (24 * 60 * 60 * 1000);
    
    // Cleanup interval: check for old processes every 30 minutes
    this.cleanupInterval = parseInt(process.env.WHATSAPP_CLEANUP_INTERVAL) || (30 * 60 * 1000);
    
    // Start periodic cleanup
    this.startPeriodicCleanup();
    
    // Start message cache cleanup
    setInterval(() => this.cleanupMessageCache(), 60 * 1000);
    
    logger.info(`WhatsApp Service initialized with inactivity timeout: ${this.inactivityTimeout / 1000 / 60} minutes`);
  }

  /**
   * Check if message was already processed (deduplication)
   */
  isMessageProcessed(messageId) {
    if (!messageId) return false;
    
    const cached = this.processedMessages.get(messageId);
    if (cached) {
      const age = Date.now() - cached;
      if (age < this.MESSAGE_CACHE_TTL) {
        return true;
      }
      this.processedMessages.delete(messageId);
    }
    return false;
  }

  /**
   * Mark message as processed
   */
  markMessageProcessed(messageId) {
    if (!messageId) return;
    
    if (this.processedMessages.size >= this.MESSAGE_CACHE_MAX_SIZE) {
      const entries = Array.from(this.processedMessages.entries());
      entries.sort((a, b) => a[1] - b[1]);
      for (let i = 0; i < 100; i++) {
        this.processedMessages.delete(entries[i][0]);
      }
    }
    
    this.processedMessages.set(messageId, Date.now());
  }

  /**
   * Clean up old message cache entries
   */
  cleanupMessageCache() {
    const now = Date.now();
    for (const [messageId, timestamp] of this.processedMessages.entries()) {
      if (now - timestamp > this.MESSAGE_CACHE_TTL) {
        this.processedMessages.delete(messageId);
      }
    }
  }

  /**
   * Set Socket.io instance for real-time updates
   */
  setSocketIO(io) {
    this.io = io;
  }

  /**
   * Get session directory path for a company (same as LocalAuth)
   */
  getSessionPath(companyId) {
    const dataPath = path.resolve(process.env.WHATSAPP_SESSION_PATH || './sessions/whatsapp');
    return path.join(dataPath, `session-${companyId}`);
  }

  /**
   * Kill Chrome/browser processes that are using the given userDataDir
   */
  async killBrowserProcessesForUserDataDir(userDataDir) {
    const { exec } = await import('child_process');
    const { promisify } = await import('util');
    const execAsync = promisify(exec);
    const resolvedPath = path.resolve(userDataDir);
    try {
      // Find PIDs whose command line contains the session path
      const cmd = `ps -eo pid,args --no-headers 2>/dev/null | grep -F "${resolvedPath}" | grep -v grep | awk '{print $1}'`;
      const { stdout } = await execAsync(cmd).catch(() => ({ stdout: '' }));
      const pids = (stdout || '').trim().split(/\s+/).filter(Boolean);
      let killed = 0;
      for (const pid of pids) {
        if (!/^\d+$/.test(pid)) continue;
        try {
          await execAsync(`kill -9 ${pid}`);
          killed++;
          logger.info(`Killed browser process ${pid} using session dir ${resolvedPath}`);
        } catch (e) {
          logger.warn(`Failed to kill process ${pid}: ${e.message}`);
        }
      }
      if (killed > 0) {
        // Brief wait for process to release lockfile
        await new Promise(r => setTimeout(r, 1500));
      }
      return killed;
    } catch (err) {
      if (err.code !== 1) logger.error('killBrowserProcessesForUserDataDir:', err.message);
      return 0;
    }
  }

  /**
   * Remove Chrome lockfile from session directory so a new browser can start
   */
  removeSessionLockfile(userDataDir) {
    const lockfile = path.join(path.resolve(userDataDir), 'lockfile');
    const singletonLock = path.join(path.resolve(userDataDir), 'SingletonLock');
    try {
      if (fs.existsSync(lockfile)) {
        fs.unlinkSync(lockfile);
        logger.info(`Removed lockfile: ${lockfile}`);
      }
      if (fs.existsSync(singletonLock)) {
        fs.unlinkSync(singletonLock);
        logger.info(`Removed SingletonLock: ${singletonLock}`);
      }
    } catch (err) {
      logger.warn(`Could not remove lockfile(s) for ${userDataDir}: ${err.message}`);
    }
  }

  /**
   * Clear stale browser lock for a company's session (kill processes + remove lockfile)
   */
  async clearStaleSessionLock(companyId) {
    const sessionPath = this.getSessionPath(companyId);
    await this.clearStaleSessionLockByPath(sessionPath);
  }

  /**
   * Clear stale browser lock by session path (kill processes + remove lockfile)
   */
  async clearStaleSessionLockByPath(userDataDir) {
    if (!userDataDir) return;
    const resolved = path.resolve(userDataDir);
    await this.killBrowserProcessesForUserDataDir(resolved);
    this.removeSessionLockfile(resolved);
  }

  /**
   * Initialize WhatsApp client for a company
   */
  async initializeClient(companyId, isRetry = false) {
    // Check if client already exists and is connected
    if (this.clients.has(companyId)) {
      const existingClient = this.clients.get(companyId);
      
      // If client exists and is connected, return connected status
      if (existingClient.info) {
        this.updateLastActivity(companyId);
        return { status: 'connected', info: existingClient.info };
      }
    }

    // Check if client is already being initialized (race condition prevention)
    if (this.initializingClients.has(companyId)) {
      logger.info(`Client for company ${companyId} already initializing, waiting for existing initialization...`);
      try {
        // Wait for the existing initialization to complete
        await this.initializingClients.get(companyId);
        // After waiting, check if client is now connected
        const client = this.clients.get(companyId);
        if (client && client.info) {
          this.updateLastActivity(companyId);
          return { status: 'connected', info: client.info };
        }
        // If still initializing, return current status
        const qr = this.qrCodes.get(companyId);
        if (qr) {
          return { status: 'initializing', qr };
        }
        return { status: 'initializing' };
      } catch (error) {
        // If initialization failed, remove from map and try again below
        logger.warn(`Previous initialization for company ${companyId} failed: ${error.message}`);
        this.initializingClients.delete(companyId);
      }
    }

    // If client exists but not connected and not initializing, check QR
    if (this.clients.has(companyId)) {
      const qr = this.qrCodes.get(companyId);
      if (qr) {
        logger.info(`Client for company ${companyId} already initializing, returning existing QR`);
        return { status: 'initializing', qr };
      }
      logger.info(`Client for company ${companyId} exists but not connected, waiting for initialization`);
      return { status: 'initializing' };
    }

    // Get channel configuration
    const channel = await executeWithRetry(async () => {
      return await prisma.channel.findFirst({
        where: {
          companyId,
          type: CHANNEL_TYPES.WHATSAPP,
        },
      });
    });

    if (!channel) {
      throw new Error('WhatsApp channel not configured');
    }

    // Create initialization promise and store it to prevent race conditions
    const initPromise = (async () => {
      try {
        logger.info(`Starting WhatsApp client initialization for company ${companyId}`);

        // Create new WhatsApp client with updated settings for v1.34+
        const client = new Client({
          authStrategy: new LocalAuth({
            clientId: companyId,
            dataPath: process.env.WHATSAPP_SESSION_PATH || './sessions/whatsapp',
          }),
          puppeteer: {
            headless: true,
            args: [
              '--no-sandbox',
              '--disable-setuid-sandbox',
              '--disable-dev-shm-usage',
              '--disable-accelerated-2d-canvas',
              '--no-first-run',
              '--no-zygote',
              '--disable-gpu',
              '--disable-blink-features=AutomationControlled',
              '--disable-features=IsolateOrigins,site-per-process',
              '--single-process',
              '--disable-extensions',
            ],
            defaultViewport: {
              width: 1280,
              height: 720,
            },
            timeout: 60000,
            protocolTimeout: 120000, // 2 min - avoid "Runtime.callFunctionOn timed out" during send (Method 0/4)
          },
          // Updated settings for v1.34+
          webVersionCache: {
            type: 'remote',
            remotePath: 'https://raw.githubusercontent.com/AliYmn/whatsapp-web-versions/main/html/{version}.html',
          },
          // Disable sendSeen to avoid errors with new WhatsApp Web interface
          markMessageAsRead: false,
        });

        // Store client immediately to prevent other calls from creating duplicates
        this.clients.set(companyId, client);
        
        // Setup event handlers
        this.setupEventHandlers(client, companyId, channel.id);

        // Clear any stale browser lock for this session before launching (avoids "browser is already running")
        await this.clearStaleSessionLock(companyId);

        // Initialize client
        await client.initialize();

        // Setup error handler for puppeteer (after initialization)
        try {
          const page = await client.pupPage;
          if (page) {
            // Handle page errors
            page.on('error', (error) => {
              logger.error(`Puppeteer page error for company ${companyId}:`, {
                message: error.message,
                stack: error.stack
              });
            });
            
            // Handle page crashes
            page.on('pageerror', (error) => {
              logger.error(`Puppeteer page error for company ${companyId}:`, {
                message: error.message
              });
            });
            
            // Handle console errors from WhatsApp Web
            page.on('console', (msg) => {
              if (msg.type() === 'error') {
                logger.debug(`WhatsApp Web console error for company ${companyId}: ${msg.text()}`);
              }
            });
            
            logger.debug(`Puppeteer error handlers setup for company ${companyId}`);
          }
        } catch (err) {
          logger.warn(`Could not setup puppeteer error handlers for company ${companyId}: ${err.message}`);
        }

        // Initialize metadata for this client
        this.initializeClientMetadata(companyId);

        logger.info(`WhatsApp client initialization completed for company ${companyId}`);
        return { status: 'initializing' };
      } catch (error) {
        // Handle "browser is already running" by killing stale process and retrying once
        const browserAlreadyRunningMatch = (error.message || '').match(/The browser is already running for (.+?)\. Use/);
        if (browserAlreadyRunningMatch && !isRetry) {
          const sessionPath = browserAlreadyRunningMatch[1].trim();
          logger.warn(`Browser already running for session, clearing stale lock and retrying: ${sessionPath}`);
          this.clients.delete(companyId);
          this.qrCodes.delete(companyId);
          this.initializingClients.delete(companyId);
          await this.clearStaleSessionLockByPath(sessionPath);
          return await this.initializeClient(companyId, true);
        }

        // Remove client from map if initialization failed
        logger.error(`WhatsApp client initialization failed for company ${companyId}:`, {
          message: error.message,
          stack: error.stack,
          name: error.name,
          code: error.code
        });
        
        // Cleanup resources
        this.clients.delete(companyId);
        this.qrCodes.delete(companyId);
        
        // Update channel status to error
        try {
          await this.updateChannelStatus(channel.id, CHANNEL_STATUS.ERROR);
        } catch (updateError) {
          logger.error(`Failed to update channel status after init error: ${updateError.message}`);
        }
        
        // Determine if error is retryable
        const isRetryable = this.isInitializationErrorRetryable(error);
        
        if (isRetryable) {
          logger.info(`Initialization error is retryable for company ${companyId}`);
        } else {
          logger.error(`Initialization error is NOT retryable for company ${companyId}`);
        }
        
        throw error;
      } finally {
        // Remove initialization promise from map
        this.initializingClients.delete(companyId);
      }
    })();

    // Store the promise to prevent concurrent initializations
    this.initializingClients.set(companyId, initPromise);

    // Wait for initialization to complete
    return await initPromise;
  }
  
  /**
   * Initialize metadata for a client (activity tracking, timeout, etc.)
   */
  initializeClientMetadata(companyId) {
    const metadata = {
      lastActivity: new Date(),
      timeoutTimer: null,
      healthCheckTimer: null,
      createdAt: new Date(),
    };
    
    this.clientMetadata.set(companyId, metadata);
    
    // Set timeout for inactivity
    this.resetInactivityTimeout(companyId);
    
    // Start periodic health check for connected clients
    this.startHealthCheck(companyId);
    
    logger.info(`Client metadata initialized for company ${companyId}`);
  }
  
  /**
   * Start periodic health check for a connected client
   */
  startHealthCheck(companyId) {
    const metadata = this.clientMetadata.get(companyId);
    if (!metadata) return;
    
    // Clear existing health check
    if (metadata.healthCheckTimer) {
      clearInterval(metadata.healthCheckTimer);
    }
    
    // Track consecutive health check failures
    metadata.healthCheckFailures = 0;
    const MAX_HEALTH_CHECK_FAILURES = 3;
    
    // Check client health every 30 seconds
    metadata.healthCheckTimer = setInterval(async () => {
      const client = this.clients.get(companyId);
      if (!client) {
        // Client removed, stop health check
        if (metadata.healthCheckTimer) {
          clearInterval(metadata.healthCheckTimer);
          metadata.healthCheckTimer = null;
        }
        return;
      }
      
      try {
        // Only check if client is connected
        if (client.info) {
          const state = await client.getState();
          logger.debug(`Health check for company ${companyId}: state=${state}`);
          
          // Check if state indicates a problem
          if (state === null || state === undefined) {
            metadata.healthCheckFailures++;
            logger.warn(`Health check: state is null for company ${companyId} (failure ${metadata.healthCheckFailures}/${MAX_HEALTH_CHECK_FAILURES})`);
            
            // If multiple consecutive failures, try to reconnect
            if (metadata.healthCheckFailures >= MAX_HEALTH_CHECK_FAILURES) {
              logger.error(`Health check: Too many failures for company ${companyId}, attempting reconnection...`);
              metadata.healthCheckFailures = 0;
              
              // Stop health check
              clearInterval(metadata.healthCheckTimer);
              metadata.healthCheckTimer = null;
              
              // Cleanup and reconnect
              await this.cleanupClient(companyId);
              
              // Wait 5 seconds before reconnect
              setTimeout(async () => {
                try {
                  logger.info(`Initiating health check reconnection for company ${companyId}`);
                  await this.initializeClient(companyId);
                } catch (reconnectError) {
                  logger.error(`Health check reconnection failed for company ${companyId}: ${reconnectError.message}`);
                }
              }, 5000);
            }
          } else if (state !== 'CONNECTED' && state !== 'OPENING') {
            // State is not connected but not null - log warning
            metadata.healthCheckFailures++;
            logger.warn(`Client health check: company ${companyId} state is ${state} (failure ${metadata.healthCheckFailures}/${MAX_HEALTH_CHECK_FAILURES})`);
            
            if (metadata.healthCheckFailures >= MAX_HEALTH_CHECK_FAILURES) {
              logger.error(`Health check: Persistent bad state for company ${companyId}, attempting reconnection...`);
              metadata.healthCheckFailures = 0;
              
              clearInterval(metadata.healthCheckTimer);
              metadata.healthCheckTimer = null;
              
              await this.cleanupClient(companyId);
              
              setTimeout(async () => {
                try {
                  await this.initializeClient(companyId);
                } catch (reconnectError) {
                  logger.error(`Health check reconnection failed: ${reconnectError.message}`);
                }
              }, 5000);
            }
          } else {
            // State is good: reset failure counter and reset inactivity timeout (keep session alive)
            metadata.healthCheckFailures = 0;
            this.updateLastActivity(companyId);
          }
        } else {
          // No client.info - check if getState() says we're connected (fallback for some versions)
          try {
            const state = await client.getState();
            if (state === 'CONNECTED') {
              // Client is actually connected, reset failures and keep session alive
              metadata.healthCheckFailures = 0;
              this.updateLastActivity(companyId);
              logger.info(`Health check: client.info missing but getState()=CONNECTED for company ${companyId}, considering healthy`);
            } else {
              // Client not connected
              metadata.healthCheckFailures++;
              logger.warn(`Health check: no client.info for company ${companyId}, getState()=${state} (failure ${metadata.healthCheckFailures}/${MAX_HEALTH_CHECK_FAILURES})`);
            }
          } catch (stateError) {
            // Can't get state - increment failures
            metadata.healthCheckFailures++;
            logger.warn(`Health check: no client.info and getState failed for company ${companyId} (failure ${metadata.healthCheckFailures}/${MAX_HEALTH_CHECK_FAILURES})`);
          }
          
          if (metadata.healthCheckFailures >= MAX_HEALTH_CHECK_FAILURES) {
            logger.error(`Health check: No client info for ${MAX_HEALTH_CHECK_FAILURES} checks, reconnecting...`);
            metadata.healthCheckFailures = 0;
            
            clearInterval(metadata.healthCheckTimer);
            metadata.healthCheckTimer = null;
            
            await this.cleanupClient(companyId);
            
            setTimeout(async () => {
              try {
                await this.initializeClient(companyId);
              } catch (reconnectError) {
                logger.error(`Health check reconnection failed: ${reconnectError.message}`);
              }
            }, 5000);
          }
        }
      } catch (error) {
        metadata.healthCheckFailures++;
        logger.warn(`Health check failed for company ${companyId}: ${error.message} (failure ${metadata.healthCheckFailures}/${MAX_HEALTH_CHECK_FAILURES})`);
        
        // If too many failures, attempt reconnect
        if (metadata.healthCheckFailures >= MAX_HEALTH_CHECK_FAILURES) {
          logger.error(`Health check: Too many exceptions for company ${companyId}, reconnecting...`);
          metadata.healthCheckFailures = 0;
          
          clearInterval(metadata.healthCheckTimer);
          metadata.healthCheckTimer = null;
          
          await this.cleanupClient(companyId);
          
          setTimeout(async () => {
            try {
              await this.initializeClient(companyId);
            } catch (reconnectError) {
              logger.error(`Health check reconnection failed: ${reconnectError.message}`);
            }
          }, 5000);
        }
      }
    }, 30000); // Check every 30 seconds
  }
  
  /**
   * Update last activity time for a client
   */
  updateLastActivity(companyId) {
    const metadata = this.clientMetadata.get(companyId);
    if (metadata) {
      metadata.lastActivity = new Date();
      // Reset inactivity timeout
      this.resetInactivityTimeout(companyId);
    }
  }
  
  /**
   * Reset inactivity timeout for a client
   */
  resetInactivityTimeout(companyId) {
    const metadata = this.clientMetadata.get(companyId);
    if (!metadata) return;
    
    // Clear existing timeout
    if (metadata.timeoutTimer) {
      clearTimeout(metadata.timeoutTimer);
      metadata.timeoutTimer = null;
    }
    
    // Set new timeout
    metadata.timeoutTimer = setTimeout(async () => {
      await this.handleInactivityTimeout(companyId);
    }, this.inactivityTimeout);
    
    logger.debug(`Inactivity timeout reset for company ${companyId}`);
  }
  
  /**
   * Handle inactivity timeout - close Chrome processes
   */
  async handleInactivityTimeout(companyId) {
    logger.warn(`Inactivity timeout reached for company ${companyId}. Closing Chrome processes...`);
    
    const client = this.clients.get(companyId);
    if (!client) {
      logger.info(`Client for company ${companyId} already removed`);
      return;
    }
    
    try {
      // Get browser instance from client
      const browser = await client.pupBrowser;
      
      if (browser) {
        // Close browser and all its pages
        await browser.close();
        logger.info(`Browser closed for company ${companyId} due to inactivity`);
      }
      
      // Disconnect client gracefully
      await this.disconnectClient(companyId, 'inactivity_timeout');
      
    } catch (error) {
      logger.error(`Error closing browser for company ${companyId}:`, error);
      // Force cleanup even if error occurs
      await this.cleanupClient(companyId);
    }
  }
  
  /**
   * Cleanup client resources (without updating DB status)
   */
  async cleanupClient(companyId) {
    const client = this.clients.get(companyId);
    const metadata = this.clientMetadata.get(companyId);
    
    // Clear timeout timer
    if (metadata?.timeoutTimer) {
      clearTimeout(metadata.timeoutTimer);
    }
    
    // Clear health check timer
    if (metadata?.healthCheckTimer) {
      clearInterval(metadata.healthCheckTimer);
    }
    
    // Remove from maps first so status/UI can show disconnected immediately
    this.clients.delete(companyId);
    this.qrCodes.delete(companyId);
    this.clientMetadata.delete(companyId);
    this.initializingClients.delete(companyId); // Remove initialization promise if exists

    // Try to destroy client if it exists (with timeout so we don't hang)
    if (client) {
      const DESTROY_TIMEOUT_MS = 10000;
      try {
        await Promise.race([
          client.destroy(),
          new Promise((_, reject) => setTimeout(() => reject(new Error('destroy_timeout')), DESTROY_TIMEOUT_MS))
        ]);
        logger.info(`Client cleaned up for company ${companyId}`);
      } catch (error) {
        if (error?.message === 'destroy_timeout') {
          logger.warn(`Destroy timeout for company ${companyId}, client removed from map`);
        } else {
          logger.error(`Error destroying client for company ${companyId}:`, error?.message || error);
        }
      }
    }
  }
  
  /**
   * Disconnect client (with DB update)
   */
  async disconnectClient(companyId, reason = 'manual') {
    await this.cleanupClient(companyId);
    
    // Update channel status
    const channel = await executeWithRetry(async () => {
      return await prisma.channel.findFirst({
        where: {
          companyId,
          type: CHANNEL_TYPES.WHATSAPP,
        },
      });
    });

    if (channel) {
      await this.updateChannelStatus(channel.id, CHANNEL_STATUS.DISCONNECTED);
    }
    
    // Emit to frontend
    if (this.io) {
      this.io.to(`company:${companyId}`).emit('whatsapp:disconnected', { reason });
    }
  }
  
  /**
   * Start periodic cleanup of old processes
   */
  startPeriodicCleanup() {
    setInterval(async () => {
      await this.cleanupOldProcesses();
    }, this.cleanupInterval);
    
    logger.info(`Periodic cleanup started (every ${this.cleanupInterval / 1000 / 60} minutes)`);
  }
  
  /**
   * Cleanup old and stuck processes
   */
  async cleanupOldProcesses() {
    logger.info('Starting periodic cleanup of old Chrome processes...');
    
    const now = new Date();
    const maxAge = 24 * 60 * 60 * 1000; // 24 hours
    const gracePeriod = 5 * 60 * 1000; // 5 minutes grace period for newly connected clients
    
    for (const [companyId, metadata] of this.clientMetadata.entries()) {
      const client = this.clients.get(companyId);
      
      if (!client) {
        // Client doesn't exist, remove metadata
        this.clientMetadata.delete(companyId);
        continue;
      }
      
      const age = now - metadata.createdAt;
      
      // Give newly created clients a grace period - don't check them immediately
      if (age < gracePeriod) {
        logger.debug(`Skipping cleanup check for newly created client ${companyId} (age: ${Math.round(age / 1000)} seconds)`);
        continue;
      }
      
      // Check if client is stuck (no info after long time)
      if (age > maxAge && !client.info) {
        logger.warn(`Stuck client detected for company ${companyId} (age: ${Math.round(age / 1000 / 60)} minutes). Cleaning up...`);
        await this.cleanupClient(companyId);
        continue;
      }
      
      // Only check browser connection if client is ready (has info)
      // This prevents checking browsers that are still initializing
      if (!client.info) {
        // Client not ready yet, but not old enough to be considered stuck
        // Skip browser check for now
        logger.debug(`Client ${companyId} not ready yet (no info), skipping browser check`);
        continue;
      }
      
      // Check for zombie Chrome processes (client exists but browser is dead)
      // Only check if client is already connected
      try {
        const browser = await client.pupBrowser;
        if (!browser) {
          logger.warn(`No browser instance found for company ${companyId}. Cleaning up...`);
          await this.cleanupClient(companyId);
          continue;
        }
        
        // Check if browser is connected
        if (!browser.isConnected()) {
          logger.warn(`Zombie browser detected for company ${companyId} (browser not connected). Cleaning up...`);
          await this.cleanupClient(companyId);
          continue;
        }
        
        // Browser is connected and healthy
        logger.debug(`Browser check passed for company ${companyId}`);
      } catch (error) {
        // Only clean up on specific errors that indicate the browser is truly dead
        // Don't clean up on transient errors during initialization
        const errorMessage = error.message || '';
        
        // These errors indicate the browser is truly dead or inaccessible
        const fatalErrors = [
          'Target closed',
          'Session closed',
          'Browser has been closed',
          'Protocol error',
          'Connection closed'
        ];
        
        const isFatalError = fatalErrors.some(fatalError => 
          errorMessage.toLowerCase().includes(fatalError.toLowerCase())
        );
        
        if (isFatalError) {
          logger.warn(`Fatal browser error detected for company ${companyId}: ${error.message}. Cleaning up...`);
          await this.cleanupClient(companyId);
        } else {
          // Transient error - log but don't clean up
          logger.debug(`Transient error checking browser for company ${companyId}: ${error.message}. Skipping cleanup.`);
        }
      }
    }
    
    // Cleanup orphaned Chrome processes (kill Chrome processes that are not tracked)
    await this.cleanupOrphanedChromeProcesses();
  }
  
  /**
   * Cleanup orphaned Chrome/Chromium processes
   */
  async cleanupOrphanedChromeProcesses() {
    try {
      const { exec } = await import('child_process');
      const { promisify } = await import('util');
      const execAsync = promisify(exec);
      
      // Find Chrome/Chromium processes related to WhatsApp sessions
      // Look for processes with puppeteer or whatsapp in the path
      const command = "ps aux | grep -E 'puppeteer.*chrome|chrome.*puppeteer' | grep -v grep | awk '{print $2, $9}'";
      
      try {
        const { stdout } = await execAsync(command);
        const lines = stdout.trim().split('\n').filter(line => line);
        
        if (lines.length > 0) {
          const now = Date.now();
          const maxAge = 24 * 60 * 60 * 1000; // 24 hours in milliseconds
          let killedCount = 0;
          
          for (const line of lines) {
            const parts = line.trim().split(/\s+/);
            if (parts.length < 2) continue;
            
            const pid = parts[0];
            const startTime = parts[1];
            
            // Parse start time (format: HH:MM or MMDD)
            // If process is older than 24 hours, kill it
            try {
              // Get process start time in seconds since boot
              const statCommand = `ps -p ${pid} -o etime= 2>/dev/null || echo ""`;
              const { stdout: etimeOutput } = await execAsync(statCommand).catch(() => ({ stdout: '' }));
              
              if (etimeOutput) {
                const etime = etimeOutput.trim();
                // Parse elapsed time (format: DD-HH:MM:SS or HH:MM:SS)
                let ageInSeconds = 0;
                
                if (etime.includes('-')) {
                  // Format: DD-HH:MM:SS
                  const [days, time] = etime.split('-');
                  const [hours, minutes, seconds] = time.split(':').map(Number);
                  ageInSeconds = (parseInt(days) * 86400) + (hours * 3600) + (minutes * 60) + seconds;
                } else {
                  // Format: HH:MM:SS or MM:SS
                  const parts = etime.split(':').map(Number);
                  if (parts.length === 3) {
                    ageInSeconds = (parts[0] * 3600) + (parts[1] * 60) + parts[2];
                  } else if (parts.length === 2) {
                    ageInSeconds = (parts[0] * 60) + parts[1];
                  }
                }
                
                const ageInMs = ageInSeconds * 1000;
                
                // Kill processes older than 24 hours
                if (ageInMs > maxAge) {
                  logger.warn(`Killing orphaned Chrome process ${pid} (age: ${Math.round(ageInMs / 1000 / 60 / 60)} hours)`);
                  try {
                    await execAsync(`kill -9 ${pid}`);
                    killedCount++;
                  } catch (killError) {
                    logger.warn(`Failed to kill process ${pid}: ${killError.message}`);
                  }
                }
              }
            } catch (parseError) {
              // If we can't parse the age, check if it's from an old date (Nov27, Nov30, etc.)
              // These are definitely old and should be killed
              if (startTime.includes('Nov') || startTime.includes('Dec01')) {
                logger.warn(`Killing old Chrome process ${pid} (started: ${startTime})`);
                try {
                  await execAsync(`kill -9 ${pid}`);
                  killedCount++;
                } catch (killError) {
                  logger.warn(`Failed to kill process ${pid}: ${killError.message}`);
                }
              }
            }
          }
          
          if (killedCount > 0) {
            logger.info(`Cleaned up ${killedCount} orphaned Chrome processes`);
          } else if (lines.length > 0) {
            logger.info(`Found ${lines.length} Chrome processes, but none were old enough to kill`);
          }
        }
      } catch (error) {
        // No orphaned processes found (grep returns non-zero when no matches)
        if (error.code !== 1) {
          logger.error('Error checking for orphaned Chrome processes:', error.message);
        }
      }
    } catch (error) {
      logger.error('Error in cleanupOrphanedChromeProcesses:', error);
    }
  }

  /**
   * Setup WhatsApp client event handlers
   */
  setupEventHandlers(client, companyId, channelId) {
    // QR Code event
    client.on('qr', async (qr) => {
      logger.info(`QR Code received for company ${companyId} (length: ${qr?.length || 0})`);
      
      // Store QR code in memory
      this.qrCodes.set(companyId, qr);
      logger.info(`QR Code stored in memory for company ${companyId}`);

      // Print to console (for debugging)
      qrcode.generate(qr, { small: true });

      // Update channel status and store QR in database
      try {
        await this.updateChannelStatus(channelId, CHANNEL_STATUS.CONNECTING, { qrCode: qr });
        logger.info(`QR Code stored in database for company ${companyId}`);
      } catch (dbError) {
        logger.error(`Failed to store QR in database for company ${companyId}:`, dbError.message);
      }

      // Emit to frontend via Socket.io
      if (this.io) {
        const roomName = `company:${companyId}`;
        const socketsInRoom = this.io.sockets.adapter.rooms.get(roomName);
        const socketCount = socketsInRoom ? socketsInRoom.size : 0;
        logger.info(`Emitting QR to room ${roomName} (${socketCount} sockets connected)`);
        this.io.to(roomName).emit('whatsapp:qr', { qr });
      } else {
        logger.warn(`Socket.io not initialized - cannot emit QR to frontend`);
      }
    });

    // Authenticated event (after QR scan)
    client.on('authenticated', async () => {
      logger.info(`WhatsApp authenticated for company ${companyId}`);
      
      // Clear QR code since authentication successful
      this.qrCodes.delete(companyId);
      
      // Emit authentication status to frontend
      if (this.io) {
        this.io.to(`company:${companyId}`).emit('whatsapp:authenticated', {
          status: 'authenticated'
        });
      }
      
      // Force status update after a delay if ready event doesn't fire
      // This fixes issues where ready event doesn't fire in some WhatsApp Web versions
      setTimeout(async () => {
        try {
          const info = client.info;
          logger.info(`[DEBUG] Force-ready check for company ${companyId}: client.info exists=${!!info}, wid exists=${!!info?.wid}`);
          
          if (info && info.wid) {
            // Check if we're still in CONNECTING status (ready event didn't fire)
            const channel = await executeWithRetry(async () => {
              return await prisma.channel.findFirst({
                where: { id: channelId }
              });
            });
            
            if (channel && channel.status === CHANNEL_STATUS.CONNECTING) {
              logger.info(`WhatsApp force-updating status to CONNECTED for company ${companyId} (client.info exists after authenticated)`);
              
              // Update last activity
              this.updateLastActivity(companyId);
              
              // Update channel status to CONNECTED
              await this.updateChannelStatus(channelId, CHANNEL_STATUS.CONNECTED, {
                phoneNumber: info.wid.user,
                qrCode: null,
              });
              
              // Emit ready to frontend
              if (this.io) {
                this.io.to(`company:${companyId}`).emit('whatsapp:ready', {
                  phoneNumber: info.wid.user,
                });
              }
              
              logger.info(`WhatsApp client connected (forced) - Phone: ${info.wid.user}, Name: ${info.pushname || 'N/A'}`);
            }
          } else {
            // client.info doesn't exist - try to get state
            logger.warn(`[DEBUG] client.info not available for company ${companyId} after 5 seconds, trying getState...`);
            try {
              const state = await client.getState();
              logger.info(`[DEBUG] client.getState() for company ${companyId}: ${state}`);
              
              // If state is CONNECTED, force update the status
              if (state === 'CONNECTED') {
                const channel = await executeWithRetry(async () => {
                  return await prisma.channel.findFirst({
                    where: { id: channelId }
                  });
                });
                
                if (channel && channel.status === CHANNEL_STATUS.CONNECTING) {
                  logger.info(`WhatsApp force-updating status to CONNECTED for company ${companyId} (via getState)`);
                  
                  // Update last activity
                  this.updateLastActivity(companyId);
                  
                  // Clear QR code
                  this.qrCodes.delete(companyId);
                  
                  // Update client metadata status
                  const metadata = this.clientMetadata.get(companyId);
                  if (metadata) {
                    metadata.status = 'connected';
                  }
                  
                  // Update channel status to CONNECTED (without phone number since client.info is unavailable)
                  await this.updateChannelStatus(channelId, CHANNEL_STATUS.CONNECTED, {
                    qrCode: null,
                  });
                  
                  // Emit ready to frontend
                  if (this.io) {
                    this.io.to(`company:${companyId}`).emit('whatsapp:ready', {
                      status: 'connected'
                    });
                  }
                  
                  logger.info(`WhatsApp client connected (forced via getState) for company ${companyId}`);
                }
              }
            } catch (stateErr) {
              logger.error(`[DEBUG] client.getState() failed for company ${companyId}: ${stateErr.message}`);
            }
          }
        } catch (error) {
          logger.warn(`Error in authenticated force-ready check for company ${companyId}: ${error.message}`);
        }
      }, 5000); // Wait 5 seconds after authenticated event
    });

    // Loading screen event (shows loading progress)
    let loadingTimeout = null;
    client.on('loading_screen', (percent, message) => {
      logger.info(`WhatsApp loading for company ${companyId}: ${percent}% - ${message}`);
      
      // Emit loading progress to frontend
      if (this.io) {
        this.io.to(`company:${companyId}`).emit('whatsapp:loading', {
          percent,
          message
        });
      }
      
      // If loading reaches 100%, set a timeout to force ready state
      if (percent >= 100) {
        // Clear any existing timeout
        if (loadingTimeout) {
          clearTimeout(loadingTimeout);
        }
        
        // Wait 10 seconds after 100% loading, then check if ready event fired
        loadingTimeout = setTimeout(async () => {
          try {
            // First check if client.info exists (more reliable than getState)
            const info = client.info;
            
            if (info && info.wid) {
              logger.info(`WhatsApp force-marking ready for company ${companyId} (client.info exists)`);
              
              // Clear QR code
              this.qrCodes.delete(companyId);
              
              // Update last activity
              this.updateLastActivity(companyId);
              
              // Update channel status
              await this.updateChannelStatus(channelId, CHANNEL_STATUS.CONNECTED, {
                phoneNumber: info.wid.user,
                qrCode: null,
              });
              
              // Emit to frontend
              if (this.io) {
                this.io.to(`company:${companyId}`).emit('whatsapp:ready', {
                  phoneNumber: info.wid.user,
                });
              }
              return;
            }
            
            // Fallback: Check if client is ready by trying to get state
            const state = await client.getState();
            logger.info(`WhatsApp state after loading 100% for company ${companyId}: ${state}`);
            
            if (state === 'CONNECTED') {
              logger.info(`WhatsApp force-marking ready via getState for company ${companyId}`);
              
              // Clear QR code
              this.qrCodes.delete(companyId);
              
              // Get client info again
              const clientInfo = client.info;
              
              // Update last activity
              this.updateLastActivity(companyId);
              
              // Update channel status
              await this.updateChannelStatus(channelId, CHANNEL_STATUS.CONNECTED, {
                phoneNumber: clientInfo?.wid?.user,
                qrCode: null,
              });
              
              // Emit to frontend
              if (this.io) {
                this.io.to(`company:${companyId}`).emit('whatsapp:ready', {
                  phoneNumber: clientInfo?.wid?.user,
                });
              }
            } else if (state === null || state === undefined) {
              // State is null - try again after another delay
              logger.warn(`WhatsApp state is null for company ${companyId}, retrying in 5 seconds...`);
              
              setTimeout(async () => {
                try {
                  const retryInfo = client.info;
                  if (retryInfo && retryInfo.wid) {
                    logger.info(`WhatsApp retry - client.info exists for company ${companyId}`);
                    
                    this.qrCodes.delete(companyId);
                    this.updateLastActivity(companyId);
                    
                    await this.updateChannelStatus(channelId, CHANNEL_STATUS.CONNECTED, {
                      phoneNumber: retryInfo.wid.user,
                      qrCode: null,
                    });
                    
                    if (this.io) {
                      this.io.to(`company:${companyId}`).emit('whatsapp:ready', {
                        phoneNumber: retryInfo.wid.user,
                      });
                    }
                  } else {
                    logger.warn(`WhatsApp retry failed - client.info still null for company ${companyId}`);
                  }
                } catch (retryError) {
                  logger.warn(`WhatsApp retry check failed for company ${companyId}: ${retryError.message}`);
                }
              }, 5000);
            }
          } catch (error) {
            logger.warn(`WhatsApp force-ready check failed for company ${companyId}: ${error.message}`);
          }
        }, 10000);
      }
    });

    // Ready event
    client.on('ready', async () => {
      try {
        logger.info(`WhatsApp client ready for company ${companyId}`);
        
        // Verify client still exists in our map
        if (!this.clients.has(companyId)) {
          logger.warn(`Client ready event but client not in map for company ${companyId}`);
          return;
        }

        // Clear QR code
        this.qrCodes.delete(companyId);

        // Get client info
        const info = client.info;
        
        if (!info) {
          logger.warn(`Client ready but info is null for company ${companyId}`);
          return;
        }

        logger.info(`WhatsApp client connected - Phone: ${info.wid?.user}, Name: ${info.pushname || 'N/A'}`);
        
        // Update last activity
        this.updateLastActivity(companyId);

        // Update channel status
        await this.updateChannelStatus(channelId, CHANNEL_STATUS.CONNECTED, {
          phoneNumber: info?.wid?.user,
          qrCode: null,
        });

        // Emit to frontend
        if (this.io) {
          this.io.to(`company:${companyId}`).emit('whatsapp:ready', {
            phoneNumber: info?.wid?.user,
          });
        }

        // Verify client state after a short delay to ensure it's stable
        setTimeout(async () => {
          try {
            const currentClient = this.clients.get(companyId);
            if (currentClient && currentClient.info) {
              const state = await currentClient.getState();
              logger.info(`Client state check for company ${companyId} after ready: ${state}`);
            }
          } catch (error) {
            logger.warn(`Error checking client state after ready for company ${companyId}: ${error.message}`);
          }
        }, 5000); // Check after 5 seconds

      } catch (error) {
        logger.error(`Error in ready event handler for company ${companyId}:`, error);
      }
    });

    // Handle incoming: use BOTH 'message' and 'message_create' so we never miss (some clients fire only one).
    // Deduplication in handleIncomingMessage prevents processing the same message twice.
    const processIncoming = (message, source) => {
      if (message.fromMe) return;
      if (!client.info || !this.clients.has(companyId)) return;
      this.updateLastActivity(companyId);
      logger.info(`[WhatsApp] ${source} company ${companyId}, from: ${message?.from}, type: ${message?.type}`);
      this.handleIncomingMessage(companyId, message).catch((err) => {
        logger.error(`WhatsApp handleIncomingMessage error for company ${companyId}:`, { error: err.message, from: message?.from });
      });
    };

    client.on('message', (message) => {
      processIncoming(message, 'message');
    });

    client.on('message_create', (message) => {
      processIncoming(message, 'message_create');
    });

    // Disconnected event
    client.on('disconnected', async (reason) => {
      logger.warn(`WhatsApp disconnected for company ${companyId}: ${reason}`);
      
      // Log additional context for debugging
      logger.info(`Disconnect context for company ${companyId}:`, {
        reason,
        hadInfo: !!client.info,
        clientInMap: this.clients.has(companyId),
        metadataExists: this.clientMetadata.has(companyId),
      });

      // Cleanup client resources
      await this.cleanupClient(companyId);
      
      // Update channel status
      await this.updateChannelStatus(channelId, CHANNEL_STATUS.DISCONNECTED);

      // Emit to frontend
      if (this.io) {
        this.io.to(`company:${companyId}`).emit('whatsapp:disconnected', { reason });
      }

      // Handle auto-reconnect: same session restore for LOGOUT or unexpected disconnect (not manual/inactivity)
      if (reason === 'manual' || reason === 'shutdown' || reason === 'inactivity_timeout') {
        // User/server requested disconnect or we closed due to inactivity - do not reconnect
        return;
      }
      if (reason === 'LOGOUT') {
        logger.info(`LOGOUT detected for company ${companyId}. Attempting restore with same session...`);
      } else {
        logger.info(`Unexpected disconnection for company ${companyId} (${reason}), scheduling auto-reconnect...`);
      }
      // Reconnect after delay: initializeClient uses LocalAuth - if session still valid, reconnects without QR
      const reconnectDelayMs = reason === 'LOGOUT' ? 15000 : 10000;
      setTimeout(async () => {
        try {
          logger.info(`Attempting auto-reconnect for company ${companyId}...`);
          await this.initializeClient(companyId);
          logger.info(`Auto-reconnect succeeded for company ${companyId}`);
        } catch (reconnectError) {
          logger.error(`Auto-reconnect failed for company ${companyId}: ${reconnectError.message}`);
          if (reason === 'LOGOUT') {
            logger.info(`Company ${companyId}: Session may be invalid. User can reconnect via QR in dashboard.`);
          }
        }
      }, reconnectDelayMs);
    });

    // Authentication failure
    client.on('auth_failure', async (error) => {
      logger.error(`WhatsApp auth failed for company ${companyId}: ${error}`);
      
      await this.updateChannelStatus(channelId, CHANNEL_STATUS.ERROR);

      if (this.io) {
        this.io.to(`company:${companyId}`).emit('whatsapp:error', {
          message: 'Authentication failed',
        });
      }
    });
  }

  /**
   * Handle incoming WhatsApp message
   */
  async handleIncomingMessage(companyId, message) {
    // #region agent log
    fetch('http://localhost:7242/ingest/0a54179a-0db4-475d-9046-a009bb7cafa8',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'whatsapp.service.js:handleIncomingMessage:entry',message:'handleIncomingMessage entry',data:{companyId,messageFrom:message?.from,fromMe:!!message?.fromMe},timestamp:Date.now(),sessionId:'debug-wa',hypothesisId:'A,B,D'})}).catch(()=>{});
    // #endregion
    // Ignore messages sent by the business (only reply to messages FROM customers)
    if (message.fromMe) {
      logger.info(`WhatsApp: Skipping message fromMe for company ${companyId}`);
      return;
    }

    // Verify client is still connected
    const client = this.clients.get(companyId);
    if (!client) {
      logger.warn(`Cannot handle message - client not found for company ${companyId}`);
      return;
    }

    if (!client.info) {
      logger.warn(`Cannot handle message - client not ready for company ${companyId}`);
      return;
    }

    // Ignore status updates
    if (message.from === 'status@broadcast') {
      return;
    }

    // DEDUPLICATION: Check if this message was already processed (by id or by content+sender+time)
    const messageId = message.id?._serialized || message.id?.id || (typeof message.id === 'string' ? message.id : null);
    const body = (message.body || '').trim();
    const fallbackKey = messageId || `wc:${companyId}:${message.from}:${body.substring(0, 80)}:${Math.floor((message.timestamp || Date.now() / 1000) / 60)}`;
    if (this.isMessageProcessed(messageId || fallbackKey)) {
      logger.info(`WhatsApp: Skipping duplicate message ${messageId || fallbackKey} from ${message.from}`);
      return;
    }
    this.markMessageProcessed(messageId || fallbackKey);

    // Check client settings for group messages
    if (message.isGroupMsg) {
      try {
        const clientSettings = await executeWithRetry(async () => {
          return await prisma.clientSettings.findUnique({
            where: { companyId }
          });
        });
        
        // Default is to block group messages (allowGroupMessages = false)
        if (!clientSettings || !clientSettings.allowGroupMessages) {
          logger.info(`Group message blocked for company ${companyId} (allowGroupMessages is disabled)`);
          return;
        }
        
        logger.info(`Processing group message for company ${companyId} (allowGroupMessages is enabled)`);
      } catch (error) {
        // If we can't check settings, default to blocking group messages
        logger.warn(`Error checking group message settings: ${error.message}. Blocking group message.`);
        return;
      }
    }

    // Handle @lid (Linked Device ID) format - get real phone number
    // IMPORTANT: Keep the original sender ID for replies, but also get the phone number for conversation tracking
    let senderId = message.from; // Keep original format for replies
    let phoneNumber;
    let resolvedChatId = message.from; // This will be used for sending replies
    
    if (message.from.includes('@lid')) {
      // For @lid messages, try to get the real phone number from contact
      try {
        const contact = await message.getContact();
        if (contact && contact.number) {
          phoneNumber = contact.number;
          // Get the proper chat ID for this contact
          try {
            const numberId = await client.getNumberId(contact.number);
            if (numberId && numberId._serialized) {
              resolvedChatId = numberId._serialized;
              logger.info(`Resolved @lid to NumberId: ${resolvedChatId} (phone: ${phoneNumber})`);
            } else {
              // Use @c.us format as fallback
              resolvedChatId = `${contact.number}@c.us`;
              logger.info(`Resolved @lid to phone: ${phoneNumber}, using @c.us format`);
            }
          } catch (numIdErr) {
            // Use @c.us format as fallback
            resolvedChatId = `${contact.number}@c.us`;
            logger.warn(`Could not get NumberId for ${contact.number}: ${numIdErr.message}, using @c.us format`);
          }
        } else {
          // Fallback: extract number from @lid
          phoneNumber = message.from.replace('@lid', '');
          resolvedChatId = message.from; // Keep @lid format as fallback
          logger.warn(`Could not resolve @lid contact, using original ID: ${phoneNumber}`);
        }
      } catch (contactError) {
        // Fallback: extract number from @lid - keep original format for reply
        phoneNumber = message.from.replace('@lid', '');
        resolvedChatId = message.from; // Keep @lid format
        logger.warn(`Error getting contact for @lid: ${contactError.message}, using original ID: ${phoneNumber}`);
      }
    } else {
      phoneNumber = message.from.replace('@c.us', '');
      resolvedChatId = message.from; // Keep @c.us format
    }
    
    logger.info(`Message sender: original=${message.from}, resolved=${resolvedChatId}, phone=${phoneNumber}`);
    // Use original @lid for sending when message from linked device - Store has chat keyed by @lid (fixes "Lid is missing in chat table")
    const sendToIdForReply = (message.from && message.from.includes('@lid')) ? message.from : resolvedChatId;
    // #region agent log
    fetch('http://localhost:7242/ingest/0a54179a-0db4-475d-9046-a009bb7cafa8',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'whatsapp.service.js:resolvedChatId',message:'resolved chatId for send',data:{companyId,messageFrom:message.from,resolvedChatId,sendToIdForReply,phoneNumber},timestamp:Date.now(),sessionId:'debug-wa',hypothesisId:'B'})}).catch(()=>{});
    // #endregion
    const messageContent = message.body || '';

    logger.info(`WhatsApp message from ${phoneNumber}: ${messageContent.substring(0, 50) || '(media only)'}...`);
    logger.info(`[WhatsApp MSG] IN company=${companyId} from=${phoneNumber} resolvedChatId=${resolvedChatId} body=${(messageContent || '(media)').toString().substring(0, 500)}`);

    // Get company and channel (do not require status=CONNECTED in DB: we already have client in memory and received a message, so we are connected)
    const channel = await executeWithRetry(async () => {
      return await prisma.channel.findFirst({
        where: {
          companyId,
          type: CHANNEL_TYPES.WHATSAPP,
        },
        include: { company: true },
      });
    });

    if (!channel) {
      logger.warn(`No WhatsApp channel found for company ${companyId}`);
      return;
    }

    // Sync DB status to CONNECTED when we have a live client (fixes stale DISCONNECTED after reconnect)
    if (channel.status !== CHANNEL_STATUS.CONNECTED && client?.info) {
      try {
        await this.updateChannelStatus(channel.id, CHANNEL_STATUS.CONNECTED, {
          phoneNumber: client.info.wid?.user || channel.phoneNumber,
        });
      } catch (e) {
        logger.warn(`Could not sync channel status to CONNECTED for company ${companyId}:`, e?.message);
      }
    }

    const company = channel.company;

    // Check if bot is enabled - if disabled, don't process or send anything
    if (!company.botEnabled) {
      logger.info(`Bot disabled for company ${companyId} - ignoring message from ${phoneNumber}`);
      return;
    }

    // Get or create conversation
    let conversation = await executeWithRetry(async () => {
      return await prisma.conversation.findFirst({
        where: {
          companyId,
          userIdentifier: phoneNumber,
          channelType: CHANNEL_TYPES.WHATSAPP,
          status: 'ACTIVE',
        },
      });
    });

    if (!conversation) {
      conversation = await executeWithRetry(async () => {
        return await prisma.conversation.create({
          data: {
            companyId,
            userIdentifier: phoneNumber,
            userPhone: phoneNumber,
            channelType: CHANNEL_TYPES.WHATSAPP,
          },
        });
      });
    }

    // Get or create conversation state for order tracking
    const conversationState = await conversationStateManager.getOrCreateState(
      companyId,
      conversation.id,
      phoneNumber,
      CHANNEL_TYPES.WHATSAPP
    );

    try {
      let processedMessage = messageContent || '';
      let hasMedia = false;
      let imageUrls = [];

      // Check if message is a voice message (PTT - Push to Talk)
      const isVoiceMessage = message.type === 'ptt' || 
                            (message.hasMedia && (message.type === 'audio' || message.mimetype?.startsWith('audio/')));
      
      if (isVoiceMessage) {
        logger.info(`WhatsApp voice/PTT message detected: type=${message.type}, mimetype=${message.mimetype || 'N/A'}`);
      }

      // Process media attachments if present (including voice messages)
      if (message.hasMedia || isVoiceMessage) {
        logger.info(`WhatsApp message has media: type=${message.type}, mimetype=${message.mimetype || 'N/A'}, hasMedia=${message.hasMedia}`);
        
        const attachments = mediaProcessorService.extractAttachments(message, CHANNEL_TYPES.WHATSAPP);
        logger.info(`Extracted ${attachments.length} attachment(s) from WhatsApp message`);
        
        // Create download function for WhatsApp
        const downloadAttachment = async (attachment) => {
          try {
            const msgToDownload = attachment.message || message;
            
            logger.info(`Downloading WhatsApp media: type=${attachment.type}, mimetype=${attachment.mimetype || 'N/A'}`);
            
            const media = await msgToDownload.downloadMedia();
            
            if (!media) {
              logger.warn('Failed to download WhatsApp media - media object is null');
              return null;
            }

            if (media.data) {
              const buffer = Buffer.from(media.data, 'base64');
              logger.info(`Downloaded WhatsApp media successfully: ${buffer.length} bytes, mimetype: ${media.mimetype || 'unknown'}, type: ${attachment.type}`);
              
              // For images, store the data URL for order tracking
              if (attachment.type === 'image') {
                const dataUrl = `data:${media.mimetype || 'image/jpeg'};base64,${media.data}`;
                imageUrls.push(dataUrl);
              }
              
              return buffer;
            }
            
            logger.warn('WhatsApp media downloaded but no data field found');
            return null;
          } catch (error) {
            logger.error(`Error downloading WhatsApp attachment:`, {
              error: error.message,
              attachmentType: attachment.type,
              mimetype: attachment.mimetype,
            });
            throw error;
          }
        };

        // Process attachments using universal media processor
        const mediaResult = await mediaProcessorService.processAttachments({
          company,
          attachments,
          messageText: messageContent,
          channelType: CHANNEL_TYPES.WHATSAPP,
          downloadAttachment,
        });

        if (mediaResult.processedMessage) {
          processedMessage = mediaResult.processedMessage;
          hasMedia = mediaResult.hasMedia;
          logger.info(`Media processed successfully, processed message length: ${processedMessage.length}`);
          
          // Add images from media result
          if (mediaResult.mediaInfo?.images) {
            mediaResult.mediaInfo.images.forEach(img => {
              if (img.url) imageUrls.push(img.url);
            });
          }
        }
      }

      // Store images in conversation state for order tracking
      if (imageUrls.length > 0 && conversationStateManager.isInOrderFlow(conversationState)) {
        for (const imgUrl of imageUrls) {
          await conversationStateManager.addImageToOrder(conversationState.id, imgUrl, 'product');
        }
        logger.info(`Added ${imageUrls.length} images to order state for user ${phoneNumber}`);
      }

      // Check for incomplete order and prompt user
      if (!conversationStateManager.isInOrderFlow(conversationState)) {
        const incompleteCheck = await conversationStateManager.hasIncompleteOrder(
          companyId, 
          phoneNumber, 
          CHANNEL_TYPES.WHATSAPP
        );
        
        if (incompleteCheck.hasIncomplete) {
          // Check if user is responding to incomplete order prompt
          const userChoice = conversationStateManager.detectOrderChoice(messageContent);
          
          if (userChoice === 'continue') {
            logger.info(`User ${phoneNumber} chose to continue previous order`);
            // Keep the current state, continue with order
          } else if (userChoice === 'new') {
            logger.info(`User ${phoneNumber} chose to start new order`);
            await conversationStateManager.startNewOrder(conversationState.id);
          } else if (!incompleteCheck.state.pendingConfirmation) {
            // First time seeing incomplete order, ask user what to do
            const promptMessage = conversationStateManager.getIncompleteOrderMessage('ar');
            await this.sendMessageWithDeliveryTracking(
              companyId,
              conversation.id,
              sendToIdForReply,
              promptMessage,
              MESSAGE_TYPE.TEXT
            );
            return; // Wait for user response
          }
        }
      }

      // If no text and no media processed, skip
      if (!processedMessage || !processedMessage.trim()) {
        logger.info('WhatsApp: No message to process (no text and no media)');
        return;
      }

      logger.info(`WhatsApp message processed: ${processedMessage.substring(0, 100)}...`);

      // Generate AI response with timeout to prevent hanging (90s)
      const AI_RESPONSE_TIMEOUT_MS = 90000;
      logger.info(`Calling AI service for WhatsApp conversation ${conversation.id}, company ${companyId}`);
      let response;
      try {
        response = await Promise.race([
          aiService.generateResponse({
            companyId,
            conversationId: conversation.id,
            userIdentifier: phoneNumber,
            message: processedMessage.trim(),
            channelType: CHANNEL_TYPES.WHATSAPP,
            conversationState,
            customerImages: imageUrls,
            deferSaveAssistantMessage: true, // Save ASSISTANT only after successful WhatsApp send
          }),
          new Promise((_, reject) =>
            setTimeout(() => reject(new Error('AI_RESPONSE_TIMEOUT')), AI_RESPONSE_TIMEOUT_MS)
          ),
        ]);
      } catch (aiError) {
        if (aiError.message === 'AI_RESPONSE_TIMEOUT') {
          logger.error(`WhatsApp AI timeout for company ${companyId}, conversation ${conversation.id}`);
          await this.sendMessageWithDeliveryTracking(
            companyId,
            conversation.id,
            sendToIdForReply,
            'عذراً، يرجى المحاولة مرة أخرى بعد قليل.',
            MESSAGE_TYPE.TEXT
          );
          return;
        }
        throw aiError;
      }

      // Check if response is silent (off-topic message for service-sales companies)
      if (response.silent) {
        logger.info(`Silent response for WhatsApp message - not sending reply (reason: ${response.reason})`);
        return; // Don't send any response
      }

      // Validate bot response: reject empty, too short, or wrong/garbage replies (e.g. "طبق" from settings toast)
      const replyText = (response.message || '').trim();
      const invalidReplies = ['طبق', 'apply', 'تم تطبيق', 'تم الحفظ', 'تم بنجاح'];
      const isInvalidReply = !replyText ||
        replyText.length < 2 ||
        invalidReplies.some((r) => replyText === r || replyText.startsWith(r + ' ') || replyText.startsWith(r + '\n'));
      if (isInvalidReply) {
        logger.warn(`WhatsApp: Invalid/short bot response for company ${companyId}, not sending: "${replyText.substring(0, 50)}"`);
        await this.sendMessageWithDeliveryTracking(
          companyId,
          conversation.id,
          sendToIdForReply,
          'عذراً، لم أستطع معالجة رسالتك. يرجى المحاولة مرة أخرى.',
          MESSAGE_TYPE.TEXT
        );
        return;
      }

      // Log if order was created
      if (response.orderCreated) {
        logger.info(`✅ Order created via WhatsApp: ${response.orderNumber} for conversation ${conversation.id}`);
        
        // Update state to completed
        await conversationStateManager.completeOrder(conversationState.id, response.orderId);
        
        // Store images in order if any
        if (imageUrls.length > 0 || conversationState.orderImages) {
          const allImages = [...imageUrls];
          try {
            const stateImages = JSON.parse(conversationState.orderImages || '[]');
            stateImages.forEach(img => {
              if (img.url && !allImages.includes(img.url)) {
                allImages.push(img.url);
              }
            });
          } catch (e) {}
          
          if (allImages.length > 0) {
            await executeWithRetry(async () => {
              return await prisma.order.update({
                where: { orderNumber: response.orderNumber },
                data: { customerImages: JSON.stringify(allImages) }
              });
            });
            logger.info(`Stored ${allImages.length} customer images in order ${response.orderNumber}`);
          }
        }
      }

      // Send welcome message (with image if exists)
      if (response.welcomeMessage) {
        if (response.imageUrl) {
          // Send welcome message with image
          try {
            // Build full image URL
            const fullImageUrl = response.imageUrl.startsWith('http') 
              ? response.imageUrl 
              : `${process.env.BACKEND_URL || process.env.API_URL || 'https://workflow.anmka.com/chatbot-api'}${response.imageUrl}`;
            
            logger.info(`Sending welcome message with image to ${phoneNumber}, imageUrl: ${fullImageUrl}`);
            
            // Send image with message as caption
            await this.sendImage(companyId, phoneNumber, fullImageUrl, response.message);
            
            logger.info(`✅ Welcome message with image sent successfully to ${phoneNumber}`);
            // Save assistant message to DB only after successful send
            const meta = response.assistantMessageMetadata || {};
            await aiService.saveAssistantMessage(conversation.id, {
              content: response.message,
              tokens: response.tokens || 0,
              metadata: meta.metadata || {},
              isVoice: !!response.voiceUrl,
              voiceUrl: response.voiceUrl || null,
              voiceDuration: response.voiceDuration || null,
            });
            return;
          } catch (error) {
            logger.error(`Failed to send welcome image, falling back to text only:`, error);
            // Fall through to send text message only
          }
        }
        
        // Send welcome message as text (if no image or image failed)
        logger.info(`Sending welcome message (text only) to ${phoneNumber} via ${sendToIdForReply}`);
        const welcomeSendResult = await this.sendMessageWithDeliveryTracking(
          companyId,
          conversation.id,
          sendToIdForReply,
          response.message,
          MESSAGE_TYPE.TEXT,
          null
        );
        if (welcomeSendResult?.success) {
          logger.info(`✅ Welcome message sent successfully to ${phoneNumber}`);
          const meta = response.assistantMessageMetadata || {};
          await aiService.saveAssistantMessage(conversation.id, {
            content: response.message,
            tokens: response.tokens || 0,
            metadata: meta.metadata || {},
            isVoice: !!response.voiceUrl,
            voiceUrl: response.voiceUrl || null,
            voiceDuration: response.voiceDuration || null,
          });
        } else {
          logger.warn(`WhatsApp welcome message send failed for ${phoneNumber}, not saving to conversation`);
        }
        return;
      }

      // Send response via WhatsApp with delivery tracking
      logger.info(`Sending AI response to ${phoneNumber} via ${sendToIdForReply} (resolved: ${resolvedChatId})`);
      // #region agent log
      fetch('http://localhost:7242/ingest/0a54179a-0db4-475d-9046-a009bb7cafa8',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'whatsapp.service.js:beforeSend',message:'before sendMessageWithDeliveryTracking',data:{companyId,resolvedChatId,sendToId:sendToIdForReply,phoneNumber,conversationId:conversation.id},timestamp:Date.now(),sessionId:'debug-wa',hypothesisId:'A,B'})}).catch(()=>{});
      // #endregion
      const sendResult = await this.sendMessageWithDeliveryTracking(
        companyId,
        conversation.id,
        sendToIdForReply,
        response.message,
        response.orderCreated ? MESSAGE_TYPE.ORDER_CONFIRMATION : MESSAGE_TYPE.TEXT,
        response.voiceUrl
      );
      // #region agent log
      fetch('http://localhost:7242/ingest/0a54179a-0db4-475d-9046-a009bb7cafa8',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'whatsapp.service.js:afterSend',message:'after sendMessageWithDeliveryTracking',data:{companyId,resolvedChatId,success:!!sendResult?.success,error:sendResult?.error,deliveryLogId:sendResult?.deliveryLogId},timestamp:Date.now(),sessionId:'debug-wa',hypothesisId:'A,E'})}).catch(()=>{});
      // #endregion

      // Save assistant message and emit only when send actually succeeded (fix: some numbers don't receive but DB showed reply)
      if (sendResult?.success) {
        logger.info(`[WhatsApp MSG] OUT OK company=${companyId} to=${sendToIdForReply}`);
        const meta = response.assistantMessageMetadata || {};
        await aiService.saveAssistantMessage(conversation.id, {
          content: response.message,
          tokens: response.tokens || 0,
          metadata: meta.metadata || {},
          isVoice: !!response.voiceUrl,
          voiceUrl: response.voiceUrl || null,
          voiceDuration: response.voiceDuration || null,
        });
        if (this.io) {
          this.io.to(`company:${companyId}`).emit('conversation:update', {
            conversationId: conversation.id,
            lastMessage: response.message,
            orderCreated: response.orderCreated,
            orderNumber: response.orderNumber
          });
        }
      } else {
        logger.warn(`WhatsApp send failed for ${phoneNumber} (sendToId: ${sendToIdForReply}), reply not saved to conversation`);
        logger.info(`[WhatsApp MSG] OUT FAILED company=${companyId} to=${sendToIdForReply} body=${(response.message || '').substring(0, 300)}`);
      }
    } catch (error) {
      // Handle message limit error
      if (error.message === 'MESSAGE_LIMIT_REACHED') {
        await this.sendMessageWithDeliveryTracking(
          companyId,
          conversation.id,
          sendToIdForReply,
          'عذراً، تم استهلاك الحد الأقصى للرسائل حسب الباقة. يرجى التواصل مع مزود الخدمة لترقية الباقة.\n\nSorry, the message limit has been reached. Please contact the service provider to upgrade the plan.',
          MESSAGE_TYPE.TEXT
        );
        logger.warn(`Message limit reached for company ${companyId}`);
      } else if (error.message === 'BOT_DISABLED') {
        // Bot is disabled - don't send any message, just log and return
        logger.info(`Bot disabled for company ${companyId} - not sending response to ${phoneNumber}`);
        return;
      } else {
        logger.error(`Error handling WhatsApp message from ${phoneNumber}:`, error);
        // Only send error message if bot is enabled (not disabled)
        if (company.botEnabled) {
          try {
            await this.sendMessageWithDeliveryTracking(
              companyId,
              conversation.id,
              sendToIdForReply,
              'عذراً، حدث خطأ في معالجة رسالتك. يرجى المحاولة مرة أخرى.',
              MESSAGE_TYPE.TEXT
            );
          } catch (sendError) {
            logger.error('Failed to send error message:', sendError);
          }
        }
      }
    }
  }

  /**
   * Check if initialization error is retryable
   */
  isInitializationErrorRetryable(error) {
    const errorMessage = (error.message || '').toLowerCase();
    
    // Non-retryable errors
    const nonRetryableErrors = [
      'eaddrinuse', // Port already in use
      'eacces', // Permission denied
      'channel not configured',
      'company not found'
    ];
    
    if (nonRetryableErrors.some(e => errorMessage.includes(e))) {
      return false;
    }
    
    // Retryable errors (network, timeout, puppeteer issues)
    const retryableErrors = [
      'timeout',
      'network',
      'econnrefused',
      'econnreset',
      'puppeteer',
      'target closed',
      'session closed',
      'execution context'
    ];
    
    if (retryableErrors.some(e => errorMessage.includes(e))) {
      return true;
    }
    
    // Default: most initialization errors are retryable
    return true;
  }

  /**
   * Validate WhatsApp client connection state
   */
  async validateClientConnection(companyId) {
    const client = this.clients.get(companyId);
    
    if (!client) {
      throw new Error('WhatsApp client not connected');
    }

    // Check if client has info (connected)
    if (!client.info) {
      throw new Error('WhatsApp client not ready - no info');
    }

    // Try to get current state
    try {
      const state = await client.getState();
      if (state !== 'CONNECTED') {
        logger.warn(`WhatsApp client state is ${state} for company ${companyId}`);
        if (state === null || state === undefined) {
          throw new Error('WhatsApp client state is null - connection may be lost');
        }
      }
      return true;
    } catch (stateError) {
      logger.error(`Error checking WhatsApp state for company ${companyId}: ${stateError.message}`);
      // If we can't check state, but client.info exists, assume connected
      // This handles cases where getState fails but connection is actually fine
      if (client.info && client.info.wid) {
        logger.info(`State check failed but client.info exists, assuming connected`);
        return true;
      }
      throw new Error(`WhatsApp connection validation failed: ${stateError.message}`);
    }
  }

  /**
   * Send message with delivery tracking and retry
   */
  async sendMessageWithDeliveryTracking(companyId, conversationId, recipientId, message, messageType = MESSAGE_TYPE.TEXT, voiceUrl = null) {
    // #region agent log
    fetch('http://localhost:7242/ingest/0a54179a-0db4-475d-9046-a009bb7cafa8',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'whatsapp.service.js:sendMessageWithDeliveryTracking:entry',message:'sendMessageWithDeliveryTracking entry',data:{companyId,recipientId,conversationId,hasClient:!!this.clients.get(companyId)},timestamp:Date.now(),sessionId:'debug-wa',hypothesisId:'D'})}).catch(()=>{});
    // #endregion
    const client = this.clients.get(companyId);
    
    if (!client) {
      logger.error(`WhatsApp client not found for company ${companyId}`);
      throw new Error('WhatsApp client not connected');
    }

    // Validate connection before sending
    try {
      await this.validateClientConnection(companyId);
      logger.info(`WhatsApp connection validated for company ${companyId}`);
    } catch (validationError) {
      logger.error(`WhatsApp connection validation failed for company ${companyId}: ${validationError.message}`);
      throw new Error(`Cannot send message - ${validationError.message}`);
    }

    logger.info(`WhatsApp client ready check - companyId: ${companyId}, phoneNumber: ${client.info?.wid?.user || 'unknown'}`);

    // Format recipient ID if needed - preserve @lid format for linked devices
    let chatId;
    if (recipientId.includes('@c.us') || recipientId.includes('@lid')) {
      chatId = recipientId;
    } else {
      chatId = `${recipientId.replace(/[^\d]/g, '')}@c.us`;
    }
    
    logger.info(`WhatsApp sendMessageWithDeliveryTracking - recipientId: ${recipientId}, chatId: ${chatId}`);
    logger.info(`[WhatsApp MSG] OUT company=${companyId} to=${chatId} body=${(message || '').toString().substring(0, 500)}`);
    // #region agent log
    fetch('http://localhost:7242/ingest/0a54179a-0db4-475d-9046-a009bb7cafa8',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'whatsapp.service.js:beforeSendWithRetry',message:'before messageDeliveryService.sendWithRetry',data:{companyId,chatId,conversationId},timestamp:Date.now(),sessionId:'debug-wa',hypothesisId:'A'})}).catch(()=>{});
    // #endregion
    try {
      // Send with delivery tracking
      const result = await messageDeliveryService.sendWithRetry({
        companyId,
        conversationId,
        channelType: CHANNEL_TYPES.WHATSAPP,
        recipientId: chatId,
        messageContent: message,
        messageType,
        sendFunction: async () => {
          // Send audio message if voice is available
          if (voiceUrl) {
            try {
              const path = await import('path');
              const fs = await import('fs/promises');
              const { MessageMedia } = await import('whatsapp-web.js');
              
              const audioPath = path.default.join(
                process.cwd(),
                voiceUrl.replace(/^\//, '')
              );
              
              await fs.default.access(audioPath);
              const media = MessageMedia.fromFilePath(audioPath);
              
              await client.sendMessage(chatId, media, {
                caption: message,
              });
              
              logger.info(`Voice message sent via WhatsApp to ${chatId}`);
            } catch (audioError) {
              logger.warn(`Audio file not accessible, sending text only`);
              await client.sendMessage(chatId, message);
            }
          } else {
            logger.info(`Sending WhatsApp message to ${chatId}, message length: ${message.length}`);
            
            // Verify client is ready before sending
            if (!client.info) {
              throw new Error('WhatsApp client not ready');
            }
            
            // Use puppeteer to directly interact with WhatsApp Web UI
            let messageSent = false;
            let lastError = null;
            
            // Helper function for delay
            const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));
            
            // Helper function to check if error is a post-send error (can be safely ignored)
            const isPostSendError = (err) => {
              const errMsg = err?.message || '';
              const isPostSend = errMsg.includes('markedUnread') || 
                                 errMsg.includes('sendSeen') ||
                                 errMsg.includes('markChatUnread') ||
                                 errMsg.includes('Cannot read properties of null') ||
                                 errMsg.includes('markChatRead');
              
              if (isPostSend) {
                logger.info(`Detected post-send error (can be ignored): ${errMsg.substring(0, 100)}`);
              }
              return isPostSend;
            };
            
            // Helper function to check if error is a frame/puppeteer error (often transient)
            const isFrameError = (err) => {
              const errMsg = err?.message || '';
              return errMsg.includes('detached Frame') ||
                     errMsg.includes('Execution context was destroyed') ||
                     errMsg.includes('Target closed');
            };
            
            // Method 0: Pure UI Automation - Direct Puppeteer interaction (MOST RELIABLE)
            logger.info(`[Method 0] Trying pure UI automation for ${chatId}`);
              
              const page = await client.pupPage;
              if (page) {
                const phoneOnly = chatId.replace('@c.us', '').replace('@lid', '');
                
                const uiResult = await page.evaluate(async (phone, msg) => {
                  try {
                    // Helper to wait for element
                    const waitForElement = (selector, timeout = 5000) => {
                      return new Promise((resolve) => {
                        const startTime = Date.now();
                        const checkExist = setInterval(() => {
                          const element = document.querySelector(selector);
                          if (element) {
                            clearInterval(checkExist);
                            resolve(element);
                          } else if (Date.now() - startTime > timeout) {
                            clearInterval(checkExist);
                            resolve(null);
                          }
                        }, 100);
                      });
                    };
                    
                    // Step 1: Find or open the chat by clicking search
                    const searchBox = document.querySelector('div[contenteditable="true"][data-tab="3"]');
                    if (searchBox) {
                      searchBox.click();
                      await new Promise(r => setTimeout(r, 300));
                      
                      // Clear search box
                      searchBox.textContent = '';
                      
                      // Type phone number
                      searchBox.textContent = phone;
                      const inputEvent = new Event('input', { bubbles: true });
                      searchBox.dispatchEvent(inputEvent);
                      
                      await new Promise(r => setTimeout(r, 1500));
                      
                      // Click on the first result
                      const searchResult = document.querySelector('div[data-testid="cell-frame-container"]');
                      if (searchResult) {
                        searchResult.click();
                        await new Promise(r => setTimeout(r, 1000));
                      } else {
                        return { success: false, error: 'Search result not found' };
                      }
                    }
                    
                    // Step 2: Find the message input box
                    const messageBox = await waitForElement('div[contenteditable="true"][data-tab="10"]');
                    if (!messageBox) {
                      return { success: false, error: 'Message box not found' };
                    }
                    
                    // Step 3: Type the message
                    messageBox.click();
                    await new Promise(r => setTimeout(r, 200));
                    
                    // Insert text directly
                    messageBox.textContent = msg;
                    
                    // Trigger input event
                    const event = new InputEvent('input', {
                      bubbles: true,
                      cancelable: true,
                    });
                    messageBox.dispatchEvent(event);
                    
                    await new Promise(r => setTimeout(r, 500));
                    
                    // Step 4: Find and click send button
                    const sendButton = document.querySelector('button[data-testid="compose-btn-send"]') ||
                                     document.querySelector('span[data-testid="send"]') ||
                                     document.querySelector('button[aria-label*="Send"]') ||
                                     document.querySelector('button[aria-label*="إرسال"]');
                    
                    if (sendButton) {
                      sendButton.click();
                      await new Promise(r => setTimeout(r, 500));
                      return { success: true, method: 'Pure UI Automation' };
                    } else {
                      // Try pressing Enter key instead
                      const enterEvent = new KeyboardEvent('keydown', {
                        key: 'Enter',
                        code: 'Enter',
                        keyCode: 13,
                        which: 13,
                        bubbles: true
                      });
                      messageBox.dispatchEvent(enterEvent);
                      await new Promise(r => setTimeout(r, 500));
                      return { success: true, method: 'Pure UI Automation (Enter key)' };
                    }
                    
                  } catch (e) {
                    return { success: false, error: e.message };
                  }
                }, phoneOnly, message);
                
                if (uiResult && uiResult.success) {
                  logger.info(`✅ [Method 0] Message sent via ${uiResult.method} to ${chatId}`);
                  messageSent = true;
                } else {
                  logger.warn(`[Method 0] UI automation failed: ${uiResult?.error || 'Unknown'}`);
                  lastError = new Error(uiResult?.error || 'UI automation failed');
                }
              } else {
                logger.warn(`[Method 0] No puppeteer page available`);
              }
            
            // Method 1: Use WWebJS internal sendMessage with typing state
            if (!messageSent) {
              try {
              logger.info(`[Method 1] Trying direct WID sendMessage for ${chatId}`);
              
              const phoneOnly = chatId.replace('@c.us', '').replace('@lid', '');
              
              // Get the WID (WhatsApp ID) for the number
              let wid = null;
              try {
                const numberId = await client.getNumberId(phoneOnly);
                if (numberId) {
                  wid = numberId._serialized || numberId;
                  logger.info(`[Method 1] Got WID: ${wid}`);
                } else {
                  // If getNumberId fails, construct WID manually
                  wid = `${phoneOnly}@c.us`;
                  logger.info(`[Method 1] Using constructed WID: ${wid}`);
                }
              } catch (widErr) {
                wid = chatId; // Fallback to original chatId
                logger.warn(`[Method 1] getNumberId failed, using chatId: ${chatId}`);
              }
              
              try {
                // Use puppeteer to directly inject and send message
                const page = await client.pupPage;
                if (page) {
                  const sendResult = await page.evaluate(async (widArg, msgContent) => {
                    try {
                      // Method A: Use WWebJS internal sendMessage
                      if (window.WWebJS && window.WWebJS.sendMessage) {
                        try {
                          const wid = window.Store.WidFactory.createWid(widArg);
                          const result = await window.WWebJS.sendMessage(wid, msgContent, {});
                          if (result && result.id) {
                            return { success: true, method: 'WWebJS.sendMessage', msgId: result.id._serialized || result.id };
                          }
                        } catch (e) {}
                      }
                      
                      // Method B: Use Store.Chat.sendMessage
                      if (window.Store && window.Store.Msg) {
                        try {
                          const wid = window.Store.WidFactory.createWid(widArg);
                          const msgData = {
                            body: msgContent,
                            type: 'chat',
                            to: wid
                          };
                          const result = await window.Store.Msg.sendMsg(msgData);
                          if (result) {
                            return { success: true, method: 'Store.Msg.sendMsg', msgId: result };
                          }
                        } catch (e) {}
                      }
                      
                      // Method C: Use ChatSend
                      if (window.Store && window.Store.ChatSend) {
                        try {
                          const wid = window.Store.WidFactory.createWid(widArg);
                          const result = await window.Store.ChatSend.sendMsg({ body: msgContent, type: 'chat', to: wid });
                          if (result) {
                            return { success: true, method: 'Store.ChatSend.sendMsg', msgId: result };
                          }
                        } catch (e) {}
                      }
                      
                      return { success: false, error: 'All internal methods failed' };
                    } catch (e) {
                      return { success: false, error: e.message };
                    }
                  }, wid, message);
                  
                  if (sendResult && sendResult.success) {
                    logger.info(`✅ [Method 1] Message sent via ${sendResult.method}, msgId: ${sendResult.msgId || 'unknown'}`);
                    messageSent = true;
                  } else {
                    logger.warn(`[Method 1] Direct WID send failed: ${sendResult?.error || 'Unknown'}`);
                    lastError = new Error(sendResult?.error || 'Direct WID send failed');
                  }
                } else {
                  logger.warn(`[Method 1] No puppeteer page available`);
                }
              } catch (sendErr) {
                logger.warn(`[Method 1] Send exception: ${sendErr.message?.substring(0, 80)}`);
                lastError = sendErr;
              }
            } catch (err) {
              logger.warn(`[Method 1] Exception: ${err.message?.substring(0, 100)}`);
              lastError = err;
            }
            
            // Method 1B: Use puppeteer to open chat and send via Store.sendMessage
            if (!messageSent) {
              try {
                logger.info(`[Method 1B] Trying puppeteer Store.sendMessage for ${chatId}`);
                
                const page = await client.pupPage;
                if (page) {
                  const phoneOnly = chatId.replace('@c.us', '').replace('@lid', '');
                  
                  const sendResult = await page.evaluate(async (chatIdArg, phoneArg, messageContent) => {
                    try {
                      // Try multiple ways to get/create the chat
                      let chat = null;
                      
                      // Method A: Direct lookup
                      if (window.Store?.Chat?.get) {
                        try {
                          chat = window.Store.Chat.get(chatIdArg);
                        } catch (e) {}
                      }
                      
                      // Method B: Find in collection
                      if (!chat && window.Store?.Chat?.find) {
                        try {
                          chat = await window.Store.Chat.find(chatIdArg);
                        } catch (e) {}
                      }
                      
                      // Method C: Try with phone@c.us format
                      if (!chat && window.Store?.Chat?.find) {
                        try {
                          chat = await window.Store.Chat.find(`${phoneArg}@c.us`);
                        } catch (e) {}
                      }
                      
                      // Method D: Find or create contact first
                      if (!chat && window.Store?.Contact?.find && window.Store?.Chat?.find) {
                        try {
                          const contact = await window.Store.Contact.find(chatIdArg);
                          if (contact) {
                            chat = await window.Store.Chat.find(contact.id);
                          }
                        } catch (e) {}
                      }
                      
                      // Method E: Create new chat
                      if (!chat && window.Store?.Chat?.gadd) {
                        try {
                          chat = await window.Store.Chat.gadd(chatIdArg);
                        } catch (e) {}
                      }
                      
                      if (!chat) {
                        return { success: false, error: 'Chat not found and could not be created' };
                      }
                      
                      // Now try to send the message using internal API
                      let sent = false;
                      let msgId = null;
                      
                      // Try Method A: chat.sendMessage
                      if (chat.sendMessage && typeof chat.sendMessage === 'function') {
                        try {
                          const result = await chat.sendMessage(messageContent);
                          if (result) {
                            msgId = result.id?._serialized || result.id;
                            sent = true;
                          }
                        } catch (e) {
                          // Try next method
                        }
                      }
                      
                      // Try Method B: Store.sendMessage
                      if (!sent && window.Store?.sendMessage) {
                        try {
                          const result = await window.Store.sendMessage(chat, messageContent);
                          if (result) {
                            msgId = result.id?._serialized || result.id;
                            sent = true;
                          }
                        } catch (e) {
                          // Try next method
                        }
                      }
                      
                      // Try Method C: WWebJS.sendMessage
                      if (!sent && window.WWebJS?.sendMessage) {
                        try {
                          const result = await window.WWebJS.sendMessage(chat, messageContent, {});
                          if (result) {
                            msgId = result.id?._serialized || result.id;
                            sent = true;
                          }
                        } catch (e) {}
                      }
                      
                      return sent ? 
                        { success: true, msgId } : 
                        { success: false, error: 'All send methods failed' };
                      
                    } catch (e) {
                      return { success: false, error: e.message };
                    }
                  }, chatId, phoneOnly, message);
                  
                  if (sendResult?.success) {
                    logger.info(`✅ [Method 1B] Message sent via puppeteer Store API, msgId: ${sendResult.msgId || 'unknown'}`);
                    messageSent = true;
                  } else {
                    logger.warn(`[Method 1B] Puppeteer send failed: ${sendResult?.error || 'Unknown'}`);
                  }
                } else {
                  logger.warn(`[Method 1B] No puppeteer page available`);
                }
              } catch (pupErr) {
                logger.warn(`[Method 1B] Puppeteer error: ${pupErr.message?.substring(0, 100) || pupErr}`);
                lastError = pupErr;
              }
            }
            
            // Method 2: Try with getNumberId first, then sendMessage
            if (!messageSent) {
              try {
                await delay(200);
                logger.info(`[Method 2] Trying getNumberId + client.sendMessage for ${chatId}`);
                
                const phoneOnly = chatId.replace('@c.us', '').replace('@lid', '');
                let targetChatId = chatId;
                
                // First, verify the number and get proper ID
                try {
                  const numberId = await client.getNumberId(phoneOnly);
                  if (numberId) {
                    targetChatId = numberId._serialized;
                    logger.info(`[Method 2] Verified number, using chatId: ${targetChatId}`);
                  }
                } catch (numErr) {
                  logger.warn(`[Method 2] getNumberId failed, using original chatId: ${numErr.message?.substring(0, 50)}`);
                }
                
                // Get message count before sending
                let messagesBefore = 0;
                let chatObj = null;
                try {
                  chatObj = await client.getChatById(targetChatId);
                  if (chatObj) {
                    const msgsBefore = await chatObj.fetchMessages({ limit: 5 });
                    messagesBefore = msgsBefore?.length || 0;
                  }
                } catch (e) {
                  logger.warn(`[Method 2] Pre-send chat check failed: ${e.message?.substring(0, 50)}`);
                }
                
                let sendResult = null;
                let sendError = null;
                
                try {
                  sendResult = await client.sendMessage(targetChatId, message);
                } catch (err) {
                  sendError = err;
                }
                
                // If we got a result with an ID, it's definitely sent
                if (sendResult && sendResult.id) {
                  logger.info(`✅ [Method 2] Message sent via client.sendMessage to ${targetChatId}, msgId: ${sendResult.id._serialized || sendResult.id}`);
                  messageSent = true;
                } else if (sendError) {
                  const errMsg = sendError?.message || '';
                  
                  // For post-send errors (markedUnread, sendSeen, etc), verify message was actually sent
                  // These errors occur AFTER the message is sent successfully, but we should verify
                  if (isPostSendError(sendError)) {
                    // Wait a bit for WhatsApp to sync
                    await delay(3000);
                    
                    // Verify message appears in chat history
                    try {
                      const verifyChat = await client.getChatById(targetChatId);
                      if (verifyChat) {
                        const msgsAfter = await verifyChat.fetchMessages({ limit: 10 });
                        // More flexible matching - check if message content exists (even if timestamp is off)
                        const messageFound = msgsAfter.some(msg => {
                          if (!msg.fromMe || !msg.body) return false;
                          
                          const msgBody = msg.body.trim();
                          const expectedBody = message.trim();
                          
                          // Exact match
                          if (msgBody === expectedBody) {
                            const msgAge = Date.now() - (msg.timestamp * 1000);
                            if (msgAge < 30000) { // Sent within last 30 seconds
                              logger.info(`[Method 2] Found exact match in chat history (age: ${Math.round(msgAge/1000)}s)`);
                              return true;
                            }
                          }
                          
                          // Partial match (for long messages)
                          if (msgBody.includes(expectedBody.substring(0, 50)) || 
                              expectedBody.includes(msgBody.substring(0, 50))) {
                            const msgAge = Date.now() - (msg.timestamp * 1000);
                            if (msgAge < 30000) {
                              logger.info(`[Method 2] Found partial match in chat history (age: ${Math.round(msgAge/1000)}s)`);
                              return true;
                            }
                          }
                          
                          return false;
                        });
                        
                        if (messageFound) {
                          logger.info(`✅ [Method 2] Message verified in chat history for ${targetChatId}`);
                          logger.info(`   Note: Post-send errors (markedUnread/sendSeen) occur AFTER successful delivery`);
                          messageSent = true;
                        } else {
                          logger.warn(`[Method 2] Post-send error but message NOT found in chat history - treating as failed`);
                          logger.warn(`   Checked ${msgsAfter.length} messages, looking for: "${message.substring(0, 50)}..."`);
                          logger.warn(`   Recent fromMe messages: ${msgsAfter.filter(m => m.fromMe).slice(0, 3).map(m => `"${m.body?.substring(0, 30)}..."`).join(', ')}`);
                          lastError = new Error('Message not found in chat history after post-send error');
                        }
                      }
                    } catch (verifyErr) {
                      // If verification fails, assume it was sent (post-send errors are usually safe)
                      logger.warn(`[Method 2] Could not verify message in chat history: ${verifyErr.message?.substring(0, 50)}`);
                      logger.info(`   Assuming message sent due to post-send error pattern`);
                      messageSent = true;
                    }
                  } else {
                    logger.warn(`[Method 2] Failed: ${errMsg.substring(0, 100)}`);
                    lastError = sendError;
                  }
                } else if (sendResult) {
                  // Message sent successfully - verify it in chat history
                  await delay(2000);
                  try {
                    const verifyChat = await client.getChatById(targetChatId);
                    if (verifyChat) {
                      const msgsAfter = await verifyChat.fetchMessages({ limit: 10 });
                      // More flexible matching
                      const messageFound = msgsAfter.some(msg => {
                        if (!msg.fromMe || !msg.body) return false;
                        
                        const msgBody = msg.body.trim();
                        const expectedBody = message.trim();
                        
                        if (msgBody === expectedBody) {
                          const msgAge = Date.now() - (msg.timestamp * 1000);
                          if (msgAge < 30000) return true;
                        }
                        
                        if (msgBody.includes(expectedBody.substring(0, 50)) || 
                            expectedBody.includes(msgBody.substring(0, 50))) {
                          const msgAge = Date.now() - (msg.timestamp * 1000);
                          if (msgAge < 30000) return true;
                        }
                        
                        return false;
                      });
                      
                      if (!messageFound) {
                        logger.warn(`[Method 2] Message sent but NOT found in chat history - may not have been delivered`);
                        logger.warn(`   Checked ${msgsAfter.length} messages, looking for: "${message.substring(0, 50)}..."`);
                        // Don't mark as sent if we can't verify
                        messageSent = false;
                        lastError = new Error('Message not found in chat history after send');
                      } else {
                        logger.info(`✅ [Method 2] Message verified in chat history`);
                        messageSent = true;
                      }
                    }
                  } catch (verifyErr) {
                    // If verification fails but we have sendResult, assume sent
                    logger.info(`[Method 2] Could not verify in chat history, but sendResult exists - assuming sent`);
                  }
                }
              } catch (err) {
                logger.warn(`[Method 2] Exception: ${err.message?.substring(0, 100)}`);
                lastError = err;
              }
            }
            
            // Method 3: Try Chat object with clearState + typing
            if (!messageSent) {
              try {
                await delay(300);
                logger.info(`[Method 3] Trying Chat API with clearState for ${chatId}`);
                
                const phoneOnly = chatId.replace('@c.us', '').replace('@lid', '');
                
                // Try to get proper number ID first
                let targetChatId = chatId;
                try {
                  const numberId = await client.getNumberId(phoneOnly);
                  if (numberId) {
                    targetChatId = numberId._serialized;
                  }
                } catch (e) {}
                
                const chat = await client.getChatById(targetChatId);
                if (chat) {
                  // Get messages before sending for comparison
                  let msgsBefore = [];
                  try {
                    msgsBefore = await chat.fetchMessages({ limit: 5 });
                  } catch (e) {}
                  
                  try {
                    // Clear any cached state (don't send typing - it's misleading)
                    if (chat.clearState) {
                      await chat.clearState();
                    }
                    
                    await delay(500);
                    
                    // Send the message
                    const sendResult = await chat.sendMessage(message);
                    
                    if (sendResult && sendResult.id) {
                      logger.info(`✅ [Method 3] Message sent via Chat API to ${targetChatId}, msgId: ${sendResult.id._serialized || sendResult.id}`);
                      
                      // Verify message in chat history
                      await delay(2000);
                      try {
                        const msgsAfter = await chat.fetchMessages({ limit: 10 });
                        const messageFound = msgsAfter.some(msg => {
                          if (!msg.fromMe || !msg.body) return false;
                          const msgBody = msg.body.trim();
                          const expectedBody = message.trim();
                          if (msgBody === expectedBody) {
                            const msgAge = Date.now() - (msg.timestamp * 1000);
                            if (msgAge < 30000) return true;
                          }
                          if (msgBody.includes(expectedBody.substring(0, 50)) || 
                              expectedBody.includes(msgBody.substring(0, 50))) {
                            const msgAge = Date.now() - (msg.timestamp * 1000);
                            if (msgAge < 30000) return true;
                          }
                          return false;
                        });
                        
                        if (!messageFound) {
                          logger.warn(`[Method 3] Message sent but NOT found in chat history - may not have been delivered`);
                          logger.warn(`   Checked ${msgsAfter.length} messages, looking for: "${message.substring(0, 50)}..."`);
                          messageSent = false;
                          lastError = new Error('Message not found in chat history after send');
                        } else {
                          logger.info(`✅ [Method 3] Message verified in chat history`);
                          messageSent = true;
                        }
                      } catch (verifyErr) {
                        logger.info(`[Method 3] Could not verify in chat history, but sendResult exists - assuming sent`);
                        messageSent = true;
                      }
                    }
                  } catch (sendError) {
                    if (isPostSendError(sendError)) {
                      // Post-send errors occur AFTER message delivery - verify it was actually sent
                      await delay(3000);
                      try {
                        const msgsAfter = await chat.fetchMessages({ limit: 10 });
                        const messageFound = msgsAfter.some(msg => {
                          if (!msg.fromMe || !msg.body) return false;
                          const msgBody = msg.body.trim();
                          const expectedBody = message.trim();
                          if (msgBody === expectedBody) {
                            const msgAge = Date.now() - (msg.timestamp * 1000);
                            if (msgAge < 30000) return true;
                          }
                          if (msgBody.includes(expectedBody.substring(0, 50)) || 
                              expectedBody.includes(msgBody.substring(0, 50))) {
                            const msgAge = Date.now() - (msg.timestamp * 1000);
                            if (msgAge < 30000) return true;
                          }
                          return false;
                        });
                        
                        if (messageFound) {
                          logger.info(`✅ [Method 3] Message verified in chat history for ${targetChatId}`);
                          logger.info(`   Note: Post-send errors (markedUnread/sendSeen) occur AFTER successful delivery`);
                          messageSent = true;
                        } else {
                          logger.warn(`[Method 3] Post-send error but message NOT found in chat history - treating as failed`);
                          logger.warn(`   Checked ${msgsAfter.length} messages, looking for: "${message.substring(0, 50)}..."`);
                          lastError = new Error('Message not found in chat history after post-send error');
                        }
                      } catch (verifyErr) {
                        logger.warn(`[Method 3] Could not verify message in chat history: ${verifyErr.message?.substring(0, 50)}`);
                        logger.info(`   Assuming message sent due to post-send error pattern`);
                        messageSent = true;
                      }
                    } else {
                      logger.warn(`[Method 3] Chat API error: ${sendError.message?.substring(0, 100)}`);
                      lastError = sendError;
                    }
                  }
                } else {
                  logger.warn(`[Method 3] Could not get chat for ${targetChatId}`);
                }
              } catch (chatErr) {
                logger.warn(`[Method 3] Chat API exception: ${chatErr?.message?.substring(0, 100)}`);
                lastError = chatErr;
              }
            }
            
            // Method 4: Raw puppeteer keyboard typing (last resort)
            if (!messageSent) {
              try {
                await delay(500);
                logger.info(`[Method 4] Trying raw puppeteer keyboard for ${chatId}`);
                
                const page = await client.pupPage;
                if (page) {
                  const phoneOnly = chatId.replace('@c.us', '').replace('@lid', '');
                  
                  const typingResult = await page.evaluate(async (phone, msg) => {
                    try {
                      // Navigate to the chat by clicking on contact
                      const chatSelector = `span[title*="${phone}"], span[title*="+${phone}"]`;
                      const chatElement = document.querySelector(chatSelector);
                      
                      if (chatElement) {
                        chatElement.click();
                        await new Promise(r => setTimeout(r, 1000));
                      } else {
                        // Try to use WhatsApp Web URL navigation
                        window.location.href = `https://web.whatsapp.com/send?phone=${phone}`;
                        await new Promise(r => setTimeout(r, 2000));
                      }
                      
                      // Find and focus the message input
                      const inputSelector = 'div[contenteditable="true"][data-tab="10"]';
                      const inputElement = document.querySelector(inputSelector);
                      
                      if (inputElement) {
                        inputElement.focus();
                        await new Promise(r => setTimeout(r, 300));
                        
                        // Set the text directly
                        inputElement.textContent = msg;
                        
                        // Trigger input event
                        const event = new Event('input', { bubbles: true });
                        inputElement.dispatchEvent(event);
                        
                        await new Promise(r => setTimeout(r, 500));
                        
                        // Find and click send button
                        const sendButton = document.querySelector('button[data-tab="11"], span[data-icon="send"]');
                        if (sendButton) {
                          sendButton.click();
                          return { success: true };
                        }
                      }
                      
                      return { success: false, error: 'Could not find input or send button' };
                    } catch (e) {
                      return { success: false, error: e.message };
                    }
                  }, phoneOnly, message);
                  
                  if (typingResult?.success) {
                    logger.info(`✅ [Method 4] Message sent via raw puppeteer typing`);
                    await delay(1000);
                    
                    // Verify delivery
                    try {
                      const chat = await client.getChatById(chatId);
                      if (chat) {
                        const msgs = await chat.fetchMessages({ limit: 3 });
                        const lastMsg = msgs?.[msgs.length - 1];
                        
                        if (lastMsg && lastMsg.fromMe && lastMsg.body === message) {
                          logger.info(`✅ [Method 4] Message verified in chat history`);
                          messageSent = true;
                        }
                      }
                    } catch (e) {
                      // Assume sent if we can't verify
                      logger.info(`[Method 4] Could not verify, assuming sent`);
                      messageSent = true;
                    }
                  } else {
                    logger.warn(`[Method 4] Raw typing failed: ${typingResult?.error || 'Unknown'}`);
                  }
                } else {
                  logger.warn(`[Method 4] No puppeteer page available`);
                }
              } catch (typeErr) {
                logger.warn(`[Method 4] Raw typing exception: ${typeErr?.message?.substring(0, 100)}`);
                lastError = typeErr;
              }
            }
            
            // Final check
            if (!messageSent) {
              const errMsg = lastError?.message || 'Unknown error';
              logger.error(`❌ All send methods failed for ${chatId}:`, {
                error: errMsg,
                errorName: lastError?.name,
                errorCode: lastError?.code,
                companyId,
                chatId,
                messageLength: message.length,
                stack: lastError?.stack?.substring(0, 500)
              });
              
              // Check if this is a frame error (often transient)
              if (isFrameError(lastError)) {
                logger.warn(`Frame error detected - this is often transient and may succeed on retry`);
              }
              
              throw lastError || new Error('Failed to send message - all methods failed');
            }
          }
            
            logger.info(`✅ Message delivery completed to ${chatId}`, {
              companyId,
              messageLength: message.length,
              recipientId: chatId
            });
          }
        },
        metadata: { voiceUrl }
      });
      // #region agent log
      fetch('http://localhost:7242/ingest/0a54179a-0db4-475d-9046-a009bb7cafa8',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'whatsapp.service.js:sendWithRetryResult',message:'sendWithRetry result',data:{companyId,chatId,success:!!result?.success,error:result?.error,deliveryLogId:result?.deliveryLogId},timestamp:Date.now(),sessionId:'debug-wa',hypothesisId:'A,E'})}).catch(()=>{});
      // #endregion
      logger.info(`[WhatsApp MSG] OUT ${result?.success ? 'OK' : 'FAIL'} company=${companyId} to=${chatId} ${result?.error ? `error=${result.error}` : ''}`);
      this.updateLastActivity(companyId);
      return result;

    } catch (error) {
      // #region agent log
      fetch('http://localhost:7242/ingest/0a54179a-0db4-475d-9046-a009bb7cafa8',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'whatsapp.service.js:sendMessageWithDeliveryTracking:catch',message:'sendMessageWithDeliveryTracking threw',data:{companyId,chatId,errorMessage:error?.message,errorName:error?.name},timestamp:Date.now(),sessionId:'debug-wa',hypothesisId:'A,D'})}).catch(()=>{});
      // #endregion
      logger.error(`Failed to send WhatsApp message to ${chatId}:`, error);
      throw error;
    }
  }

  /**
   * Send message via WhatsApp with delivery tracking
   */
  async sendMessage(companyId, phoneNumber, message, messageType = MESSAGE_TYPE.TEXT) {
    logger.info(`WhatsApp sendMessage called - companyId: ${companyId}, phone: ${phoneNumber}`);
    
    const client = this.clients.get(companyId);
    
    if (!client) {
      logger.error(`WhatsApp client not found for company ${companyId}`);
      logger.info(`Available clients: ${Array.from(this.clients.keys()).join(', ')}`);
      throw new Error('WhatsApp client not connected');
    }

    // Update last activity
    this.updateLastActivity(companyId);

    // Format phone number - preserve @lid format for linked devices
    let chatId;
    if (phoneNumber.includes('@c.us') || phoneNumber.includes('@lid')) {
      chatId = phoneNumber;
    } else {
      // Clean phone number - remove non-digits
      let cleanPhone = phoneNumber.replace(/[^\d]/g, '');
      
      // Add Egypt country code (20) if the number starts with 01 (Egyptian local format)
      // Egyptian mobile numbers are 01X-XXXX-XXXX (11 digits starting with 01)
      if (cleanPhone.startsWith('01') && cleanPhone.length === 11) {
        cleanPhone = '20' + cleanPhone;
        logger.info(`Normalized Egyptian phone: ${phoneNumber} -> ${cleanPhone}`);
      }
      
      chatId = `${cleanPhone}@c.us`;
    }

    logger.info(`Sending WhatsApp message to ${chatId}`);
    
    try {
      // Use delivery tracking with retry
      const result = await messageDeliveryService.sendWithRetry({
        companyId,
        conversationId: null, // May not have conversation context
        channelType: CHANNEL_TYPES.WHATSAPP,
        recipientId: chatId,
        messageContent: message,
        messageType,
        sendFunction: async () => {
          await client.sendMessage(chatId, message);
        }
      });

      if (result.success) {
        logger.info(`WhatsApp message sent successfully to ${chatId}`);
        return { success: true, deliveryLogId: result.deliveryLogId };
      } else {
        logger.error(`WhatsApp message delivery failed to ${chatId}: ${result.error}`);
        return { success: false, error: result.error };
      }
    } catch (error) {
      logger.error(`Failed to send WhatsApp message to ${chatId}:`, error);
      
      // Log the failed delivery
      await messageDeliveryService.logDelivery({
        companyId,
        conversationId: null,
        channelType: CHANNEL_TYPES.WHATSAPP,
        recipientId: chatId,
        messageContent: message,
        messageType,
        status: DELIVERY_STATUS.FAILED,
        errorMessage: error.message
      });
      
      throw error;
    }
  }

  /**
   * Send image with optional caption via WhatsApp
   */
  async sendImage(companyId, phoneNumber, imageUrl, caption = '') {
    logger.info(`WhatsApp sendImage called - companyId: ${companyId}, phone: ${phoneNumber}, imageUrl: ${imageUrl?.substring(0, 50)}...`);
    
    const client = this.clients.get(companyId);
    
    if (!client) {
      logger.error(`WhatsApp client not found for company ${companyId}`);
      throw new Error('WhatsApp client not connected');
    }

    // Update last activity
    this.updateLastActivity(companyId);

    // Format phone number - preserve @lid format for linked devices
    let chatId;
    if (phoneNumber.includes('@c.us') || phoneNumber.includes('@lid')) {
      chatId = phoneNumber;
    } else {
      // Clean phone number - remove non-digits
      let cleanPhone = phoneNumber.replace(/[^\d]/g, '');
      
      // Add Egypt country code (20) if the number starts with 01 (Egyptian local format)
      if (cleanPhone.startsWith('01') && cleanPhone.length === 11) {
        cleanPhone = '20' + cleanPhone;
        logger.info(`Normalized Egyptian phone for image: ${phoneNumber} -> ${cleanPhone}`);
      }
      
      chatId = `${cleanPhone}@c.us`;
    }

    logger.info(`Sending WhatsApp image to ${chatId}`);
    
    try {
      // Import MessageMedia from whatsapp-web.js
      const { MessageMedia } = (await import('whatsapp-web.js')).default;
      
      let media;
      
      // Check if imageUrl is a data URL or regular URL
      if (imageUrl.startsWith('data:')) {
        // Data URL format: data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAA...
        const matches = imageUrl.match(/^data:(.+);base64,(.*)$/);
        if (matches) {
          media = new MessageMedia(matches[1], matches[2]);
        }
      } else if (imageUrl.startsWith('http')) {
        // Fetch image from URL
        media = await MessageMedia.fromUrl(imageUrl, { unsafeMime: true });
      } else if (imageUrl.startsWith('/')) {
        // Local file path
        const fs = await import('fs');
        const path = await import('path');
        const fullPath = path.join(process.cwd(), imageUrl);
        
        if (fs.existsSync(fullPath)) {
          media = MessageMedia.fromFilePath(fullPath);
        }
      }
      
      if (!media) {
        logger.error('Could not create MessageMedia from image URL');
        throw new Error('Invalid image URL');
      }

      // Send the image with optional caption
      await client.sendMessage(chatId, media, {
        caption: caption || undefined
      });

      logger.info(`WhatsApp image sent successfully to ${chatId}`);
      return { success: true };
      
    } catch (error) {
      logger.error(`Failed to send WhatsApp image to ${chatId}:`, error);
      throw error;
    }
  }

  /**
   * Send product with image via WhatsApp
   */
  async sendProductWithImage(companyId, phoneNumber, product) {
    logger.info(`Sending product with image - companyId: ${companyId}, product: ${product.title}`);
    
    const caption = `📦 *${product.title}*\n\n${product.description || ''}\n\n💰 السعر: ${product.price} ${product.currency || 'EGP'}${product.sizes ? `\n📐 المقاسات: ${product.sizes}` : ''}`;
    
    // If product has image, send it with caption
    if (product.image) {
      try {
        await this.sendImage(companyId, phoneNumber, product.image, caption);
        return { success: true, withImage: true };
      } catch (error) {
        logger.warn(`Failed to send product image, falling back to text only:`, error.message);
        // Fall back to text-only message
        await this.sendMessage(companyId, phoneNumber, caption);
        return { success: true, withImage: false };
      }
    } else {
      // No image, just send text
      await this.sendMessage(companyId, phoneNumber, caption);
      return { success: true, withImage: false };
    }
  }

  /**
   * Get QR code for company
   */
  getQRCode(companyId) {
    return this.qrCodes.get(companyId) || null;
  }

  /**
   * Disconnect WhatsApp client
   * Uses a short timeout for logout so the API returns quickly and the UI doesn't hang
   */
  async disconnect(companyId) {
    const client = this.clients.get(companyId);
    const LOGOUT_TIMEOUT_MS = 8000;

    if (client) {
      try {
        await Promise.race([
          client.logout(),
          new Promise((_, reject) => setTimeout(() => reject(new Error('logout_timeout')), LOGOUT_TIMEOUT_MS))
        ]);
      } catch (error) {
        if (error?.message === 'logout_timeout') {
          logger.warn(`Logout timeout for company ${companyId}, proceeding with cleanup`);
        } else {
          logger.warn(`Error during logout for company ${companyId}:`, error?.message || error);
        }
      }
    }

    // Always cleanup and update DB so UI shows disconnected even if logout hung
    await this.disconnectClient(companyId, 'manual');

    return { success: true };
  }
  
  /**
   * Get all active clients metadata (for monitoring)
   */
  getClientsMetadata() {
    const metadata = {};
    
    for (const [companyId, meta] of this.clientMetadata.entries()) {
      const client = this.clients.get(companyId);
      metadata[companyId] = {
        lastActivity: meta.lastActivity,
        createdAt: meta.createdAt,
        hasTimeout: !!meta.timeoutTimer,
        isConnected: !!client?.info,
        phoneNumber: client?.info?.wid?.user || null,
      };
    }
    
    return metadata;
  }
  
  /**
   * Gracefully shutdown all clients
   */
  async shutdownAll() {
    logger.info('Shutting down all WhatsApp clients...');
    
    const companyIds = Array.from(this.clients.keys());
    
    for (const companyId of companyIds) {
      try {
        await this.disconnectClient(companyId, 'shutdown');
      } catch (error) {
        logger.error(`Error shutting down client for company ${companyId}:`, error);
      }
    }
    
    logger.info('All WhatsApp clients shut down');
  }

  /**
   * Get connection status
   */
  async getStatus(companyId) {
    logger.info(`getStatus called for company ${companyId}`);
    const client = this.clients.get(companyId);
    const isInitializing = this.initializingClients.has(companyId);
    
    // Check if client exists and has info (connected)
    if (client && client.info && client.info.wid) {
      logger.info(`Company ${companyId} connected (client.info exists)`);
      return {
        status: 'connected',
        phoneNumber: client.info.wid.user,
        name: client.info.pushname,
      };
    }
    
    // Check QR code from memory first (most up-to-date)
    const qr = this.qrCodes.get(companyId);
    if (qr) {
      logger.info(`Found QR in memory for company ${companyId} (length: ${qr.length})`);
      return { status: 'waiting_qr', qr };
    }
    
    // If client exists but no info yet, it's connecting
    if (client || isInitializing) {
      logger.info(`Client exists or initializing for company ${companyId}, status: connecting`);
      
      // Try to get QR from database as fallback (client may have generated it)
      try {
        const channel = await executeWithRetry(async () => {
          return await prisma.channel.findFirst({
            where: {
              companyId,
              type: CHANNEL_TYPES.WHATSAPP,
            },
          });
        });
        
        if (channel?.qrCode) {
          logger.info(`Found QR in database for company ${companyId} (length: ${channel.qrCode.length})`);
          // Also update memory cache
          this.qrCodes.set(companyId, channel.qrCode);
          return { status: 'waiting_qr', qr: channel.qrCode };
        }
      } catch (error) {
        logger.warn(`Error getting QR from DB: ${error.message}`);
      }
      
      return { status: 'connecting' };
    }
    
    // No client in memory - check database for status
    logger.info(`No client in memory for company ${companyId}, checking database`);
    try {
      const channel = await executeWithRetry(async () => {
        return await prisma.channel.findFirst({
          where: {
            companyId,
            type: CHANNEL_TYPES.WHATSAPP,
          },
        });
      });
      
      // If DB says CONNECTED but we have no client, it's stale - mark as disconnected
      if (channel?.status === 'CONNECTED') {
        logger.warn(`DB says connected but no client for company ${companyId} - stale status`);
        // Update DB to reflect actual disconnected state
        await executeWithRetry(async () => {
          return await prisma.channel.update({
            where: { id: channel.id },
            data: { status: 'DISCONNECTED', qrCode: null },
          });
        });
        return { status: 'disconnected' };
      }
      
      // If DB says CONNECTING and has QR, but no client - QR is stale
      // Don't return stale QR codes when no client is running
      if (channel?.status === 'CONNECTING' && channel?.qrCode) {
        logger.warn(`Found stale QR in database for company ${companyId} (no client running) - not returning it`);
        return { status: 'disconnected' };
      }
      
      logger.info(`No active connection for company ${companyId}`);
    } catch (error) {
      logger.warn(`Error checking channel status from DB: ${error.message}`);
    }
    
    return { status: 'disconnected' };
  }

  /**
   * Update channel status in database
   */
  async updateChannelStatus(channelId, status, data = {}) {
    await executeWithRetry(async () => {
      return await prisma.channel.update({
        where: { id: channelId },
        data: {
          status,
          ...(data.phoneNumber && { phoneNumber: data.phoneNumber }),
          ...(data.qrCode !== undefined && { qrCode: data.qrCode }),
        ...(status === CHANNEL_STATUS.CONNECTED && { lastActiveAt: new Date() }),
        },
      });
    });
  }

  /**
   * Restore sessions on server startup
   */
  async restoreSessions() {
    const channels = await executeWithRetry(async () => {
      return await prisma.channel.findMany({
        where: {
          type: CHANNEL_TYPES.WHATSAPP,
          status: CHANNEL_STATUS.CONNECTED,
        },
      });
    });

    for (const channel of channels) {
      try {
        logger.info(`Restoring WhatsApp session for company ${channel.companyId}`);
        await this.initializeClient(channel.companyId);
      } catch (error) {
        logger.error(`Failed to restore WhatsApp session: ${error.message}`);
      }
    }
  }
}

export const whatsappService = new WhatsAppService();


