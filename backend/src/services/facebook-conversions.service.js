/**
 * Facebook Conversions API Service
 * Server-side event tracking for Facebook Ads
 */

import crypto from 'crypto';
import { logger } from '../config/logger.js';

// Facebook Conversions API endpoint
const FB_API_VERSION = 'v18.0';

class FacebookConversionsService {
  constructor() {
    this.pixelId = process.env.FB_PIXEL_ID;
    this.accessToken = process.env.FB_CONVERSIONS_API_TOKEN;
    this.testEventCode = process.env.FB_TEST_EVENT_CODE; // For testing in Events Manager
  }

  /**
   * Hash user data for privacy (required by Facebook)
   */
  hashData(data) {
    if (!data) return null;
    return crypto.createHash('sha256').update(data.toLowerCase().trim()).digest('hex');
  }

  /**
   * Format phone number for hashing
   */
  formatPhone(phone) {
    if (!phone) return null;
    // Remove all non-numeric characters and add country code if needed
    let formatted = phone.replace(/\D/g, '');
    if (formatted.startsWith('0')) {
      formatted = '20' + formatted.substring(1); // Egypt country code
    }
    return formatted;
  }

  /**
   * Send event to Facebook Conversions API
   */
  async sendEvent(eventName, userData, customData = {}, eventSourceUrl = null) {
    if (!this.pixelId || !this.accessToken) {
      logger.warn('Facebook Conversions API not configured - missing PIXEL_ID or ACCESS_TOKEN');
      return { success: false, error: 'Not configured' };
    }

    try {
      const eventTime = Math.floor(Date.now() / 1000);
      const eventId = `${eventName}_${eventTime}_${Math.random().toString(36).substring(7)}`;

      const event = {
        event_name: eventName,
        event_time: eventTime,
        event_id: eventId,
        action_source: 'website',
        user_data: {
          em: userData.email ? [this.hashData(userData.email)] : undefined,
          ph: userData.phone ? [this.hashData(this.formatPhone(userData.phone))] : undefined,
          fn: userData.firstName ? [this.hashData(userData.firstName)] : undefined,
          ln: userData.lastName ? [this.hashData(userData.lastName)] : undefined,
          client_ip_address: userData.ipAddress || undefined,
          client_user_agent: userData.userAgent || undefined,
          fbc: userData.fbc || undefined, // Facebook click ID
          fbp: userData.fbp || undefined, // Facebook browser ID
        },
        custom_data: {
          ...customData,
          currency: customData.currency || 'EGP',
        },
      };

      if (eventSourceUrl) {
        event.event_source_url = eventSourceUrl;
      }

      // Remove undefined values from user_data
      Object.keys(event.user_data).forEach(key => {
        if (event.user_data[key] === undefined) {
          delete event.user_data[key];
        }
      });

      const payload = {
        data: [event],
      };

      // Add test event code if in testing mode
      if (this.testEventCode) {
        payload.test_event_code = this.testEventCode;
      }

      const url = `https://graph.facebook.com/${FB_API_VERSION}/${this.pixelId}/events?access_token=${this.accessToken}`;

      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      const result = await response.json();

      if (response.ok) {
        logger.info(`Facebook Conversions API: ${eventName} event sent successfully`, {
          eventId,
          eventsReceived: result.events_received,
        });
        return { success: true, eventId, result };
      } else {
        logger.error('Facebook Conversions API error:', result);
        return { success: false, error: result };
      }
    } catch (error) {
      logger.error('Facebook Conversions API exception:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Track Lead event (for free trial registration)
   */
  async trackLead(userData, customData = {}) {
    return this.sendEvent('Lead', userData, {
      content_name: customData.content_name || 'Free Trial Registration',
      content_category: customData.content_category || 'Registration',
      value: customData.value || 0,
      ...customData,
    }, customData.eventSourceUrl);
  }

  /**
   * Track CompleteRegistration event
   */
  async trackCompleteRegistration(userData, customData = {}) {
    return this.sendEvent('CompleteRegistration', userData, {
      content_name: customData.content_name || 'Free Trial',
      status: customData.status || 'completed',
      value: customData.value || 0,
      ...customData,
    }, customData.eventSourceUrl);
  }

  /**
   * Track Purchase event (for subscription payments)
   */
  async trackPurchase(userData, customData = {}) {
    return this.sendEvent('Purchase', userData, {
      content_name: customData.content_name || 'Subscription',
      content_type: 'product',
      value: customData.value || 0,
      currency: customData.currency || 'EGP',
      ...customData,
    }, customData.eventSourceUrl);
  }

  /**
   * Track InitiateCheckout event
   */
  async trackInitiateCheckout(userData, customData = {}) {
    return this.sendEvent('InitiateCheckout', userData, {
      content_name: customData.content_name || 'Subscription Plan',
      value: customData.value || 0,
      ...customData,
    }, customData.eventSourceUrl);
  }

  /**
   * Track StartTrial custom event
   */
  async trackStartTrial(userData, customData = {}) {
    return this.sendEvent('StartTrial', userData, {
      trial_type: customData.trial_type || 'free_trial',
      value: customData.value || 0,
      ...customData,
    }, customData.eventSourceUrl);
  }

  /**
   * Track PageView event
   */
  async trackPageView(userData, customData = {}) {
    return this.sendEvent('PageView', userData, customData, customData.eventSourceUrl);
  }

  /**
   * Track Subscribe event (for subscription activations)
   */
  async trackSubscribe(userData, customData = {}) {
    return this.sendEvent('Subscribe', userData, {
      content_name: customData.content_name || 'ANMKA Premium Subscription',
      content_ids: customData.content_ids || ['subscription_399'],
      value: customData.value || 399,
      predicted_ltv: customData.predicted_ltv || (customData.value || 399) * 12,
      ...customData,
    }, customData.eventSourceUrl);
  }

  /**
   * Track AddToCart event (for plan selection)
   */
  async trackAddToCart(userData, customData = {}) {
    return this.sendEvent('AddToCart', userData, {
      content_name: customData.content_name || 'Subscription Plan',
      content_ids: customData.content_ids || ['subscription_399'],
      content_type: 'product',
      value: customData.value || 399,
      ...customData,
    }, customData.eventSourceUrl);
  }

  /**
   * Track ViewContent event
   */
  async trackViewContent(userData, customData = {}) {
    return this.sendEvent('ViewContent', userData, {
      content_name: customData.content_name || 'ANMKA Platform',
      content_ids: customData.content_ids || ['anmka_platform'],
      content_type: customData.content_type || 'product',
      value: customData.value || 0,
      ...customData,
    }, customData.eventSourceUrl);
  }

  /**
   * Track Contact event (for lead capture)
   */
  async trackContact(userData, customData = {}) {
    return this.sendEvent('Contact', userData, {
      content_name: customData.content_name || 'Lead Capture',
      value: 0,
      ...customData,
    }, customData.eventSourceUrl);
  }
}

export const facebookConversionsService = new FacebookConversionsService();
export default facebookConversionsService;

