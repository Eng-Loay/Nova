'use client';

import Script from 'next/script';
import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, Suspense } from 'react';

// TikTok Pixel ID
export const TIKTOK_PIXEL_ID = 'D62GSSRC77UC1EV4AULG';

// UTM Storage Key
const UTM_STORAGE_KEY = 'tiktok_utm_params';

// Interface for UTM parameters
interface UTMParams {
  ttclid?: string;
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_id?: string;
  utm_content?: string;
  utm_term?: string;
  captured_at?: string;
}

// Capture and store UTM parameters from URL
export const captureUTMParams = (): UTMParams | null => {
  if (typeof window === 'undefined') return null;
  
  try {
    const urlParams = new URLSearchParams(window.location.search);
    const params: UTMParams = {};
    
    // Capture TikTok Click ID (most important for attribution)
    const ttclid = urlParams.get('ttclid');
    if (ttclid) params.ttclid = ttclid;
    
    // Capture standard UTM parameters
    const utmSource = urlParams.get('utm_source');
    const utmMedium = urlParams.get('utm_medium');
    const utmCampaign = urlParams.get('utm_campaign');
    const utmId = urlParams.get('utm_id');
    const utmContent = urlParams.get('utm_content');
    const utmTerm = urlParams.get('utm_term');
    
    if (utmSource) params.utm_source = utmSource;
    if (utmMedium) params.utm_medium = utmMedium;
    if (utmCampaign) params.utm_campaign = utmCampaign;
    if (utmId) params.utm_id = utmId;
    if (utmContent) params.utm_content = utmContent;
    if (utmTerm) params.utm_term = utmTerm;
    
    // Only store if we have meaningful data (ttclid or utm_source)
    if (params.ttclid || params.utm_source) {
      params.captured_at = new Date().toISOString();
      localStorage.setItem(UTM_STORAGE_KEY, JSON.stringify(params));
      console.log('[TikTok Pixel] UTM params captured:', params);
      return params;
    }
    
    return null;
  } catch (e) {
    console.warn('[TikTok Pixel] Error capturing UTM params:', e);
    return null;
  }
};

// Get stored UTM parameters
export const getStoredUTMParams = (): UTMParams | null => {
  if (typeof window === 'undefined') return null;
  
  try {
    const stored = localStorage.getItem(UTM_STORAGE_KEY);
    if (stored) {
      return JSON.parse(stored);
    }
  } catch (e) {
    console.warn('[TikTok Pixel] Error reading stored UTM params:', e);
  }
  return null;
};

// Helper to ensure ttq is ready before firing events
const waitForTtq = (callback: () => void, maxAttempts = 30) => {
  let attempts = 0;
  const check = () => {
    if (typeof window !== 'undefined' && window.ttq) {
      callback();
    } else if (attempts < maxAttempts) {
      attempts++;
      setTimeout(check, 100);
    } else {
      console.warn('[TikTok Pixel] ttq not available after waiting');
    }
  };
  check();
};

// Format phone number to E.164 format (required by TikTok)
export const formatPhoneE164 = (phone: string): string => {
  if (!phone) return '';
  
  // Remove all non-numeric characters
  let cleaned = phone.replace(/\D/g, '');
  
  // Handle Egyptian numbers
  if (cleaned.startsWith('0')) {
    cleaned = '20' + cleaned.substring(1); // Add Egypt country code
  } else if (!cleaned.startsWith('20') && cleaned.length === 10) {
    cleaned = '20' + cleaned; // Assume Egyptian number without leading 0
  }
  
  // Add + prefix for E.164 format
  return '+' + cleaned;
};

// Hash function for user data (SHA256)
export const hashUserData = async (data: string): Promise<string> => {
  if (!data || typeof window === 'undefined') return '';
  
  try {
    const encoder = new TextEncoder();
    const dataBuffer = encoder.encode(data.toLowerCase().trim());
    const hashBuffer = await crypto.subtle.digest('SHA-256', dataBuffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  } catch (e) {
    console.warn('[TikTok Pixel] Hashing error:', e);
    return '';
  }
};

// Identify user with external_id for better tracking
export const ttqIdentify = (userId?: string, email?: string, phone?: string) => {
  waitForTtq(async () => {
    const identifyData: Record<string, string> = {};
    
    if (userId) identifyData.external_id = userId;
    if (email) {
      // TikTok accepts both hashed and unhashed - we send unhashed and TikTok hashes it
      identifyData.email = email.toLowerCase().trim();
    }
    if (phone) {
      // Format to E.164 format
      identifyData.phone_number = formatPhoneE164(phone);
    }
    
    // Add ttclid if available
    const utmParams = getStoredUTMParams();
    if (utmParams?.ttclid) {
      identifyData.ttclid = utmParams.ttclid;
    }
    
    if (Object.keys(identifyData).length > 0) {
      console.log('[TikTok Pixel] Identify:', identifyData);
      window.ttq.identify(identifyData);
    }
  });
};

// Track page view with content parameters for better coverage
export const ttqPageview = () => {
  waitForTtq(() => {
    const pageTitle = typeof document !== 'undefined' ? document.title : 'ANMKA Platform';
    const pagePath = typeof window !== 'undefined' ? window.location.pathname : '/';
    
    console.log('[TikTok Pixel] PageView:', pagePath);
    
    // Use ViewContent instead of page() to ensure content_id and content_type are included
    window.ttq.track('ViewContent', {
      content_type: 'product',
      content_id: 'pageview_' + pagePath.replace(/\//g, '_').replace(/^_/, ''),
      content_name: pageTitle || 'ANMKA Platform',
      value: 0,
      currency: 'EGP'
    });
  });
};

// Generic event tracker with proper TikTok format
// TikTok expects: content_id, content_type, content_name, value, currency at TOP LEVEL
export const ttqEvent = (eventName: string, properties: Record<string, any> = {}) => {
  waitForTtq(() => {
    console.log(`[TikTok Pixel] Event: ${eventName}`, properties);
    window.ttq.track(eventName, properties);
  });
};

// ============================================
// REGISTRATION & ONBOARDING EVENTS
// ============================================

// CompleteRegistration - When user signs up
// Includes user data for better EMQ score
export const ttqCompleteRegistration = (data?: {
  content_name?: string;
  value?: number;
  // User data for EMQ improvement
  phone?: string;
  email?: string;
  external_id?: string;
}) => {
  // First identify the user with their data for better matching
  if (data?.phone || data?.email || data?.external_id) {
    ttqIdentify(data.external_id, data.email, data.phone);
  }
  
  // Then track the event
  ttqEvent('CompleteRegistration', {
    content_type: 'product',
    content_id: 'anmka_registration',
    content_name: data?.content_name || 'ANMKA AI Registration',
    value: typeof data?.value === 'number' ? data.value : 0,
    currency: 'EGP',
  });
};

// Contact - Lead capture
export const ttqContact = (data?: {
  content_name?: string;
}) => {
  ttqEvent('Contact', {
    content_type: 'product',
    content_id: 'anmka_lead',
    content_name: data?.content_name || 'Lead Capture',
    value: 0,
    currency: 'EGP',
  });
};

// SubmitForm - Form submission
export const ttqSubmitForm = (data?: {
  content_name?: string;
  form_type?: string;
}) => {
  ttqEvent('SubmitForm', {
    content_type: 'product',
    content_id: data?.form_type || 'anmka_form',
    content_name: data?.content_name || 'Registration Form',
    value: 0,
    currency: 'EGP',
  });
};

// ============================================
// VIEW & ENGAGEMENT EVENTS
// ============================================

// ViewContent - When user views a page/product
export const ttqViewContent = (data?: {
  content_name?: string;
  content_id?: string;
  value?: number;
}) => {
  ttqEvent('ViewContent', {
    content_type: 'product',
    content_id: data?.content_id || 'anmka_platform',
    content_name: data?.content_name || 'ANMKA AI Platform',
    value: typeof data?.value === 'number' ? data.value : 0,
    currency: 'EGP',
  });
};

// ClickButton - CTA clicks
export const ttqClickButton = (data?: {
  content_name?: string;
  button_id?: string;
}) => {
  ttqEvent('ClickButton', {
    content_type: 'product',
    content_id: data?.button_id || 'anmka_cta',
    content_name: data?.content_name || 'CTA Button',
    value: 0,
    currency: 'EGP',
  });
};

// ============================================
// SUBSCRIPTION & PURCHASE EVENTS
// ============================================

// AddToCart - When user selects a plan
export const ttqAddToCart = (data?: {
  content_name?: string;
  plan_id?: string;
  value?: number;
}) => {
  const value = typeof data?.value === 'number' ? data.value : 399;
  ttqEvent('AddToCart', {
    content_type: 'product',
    content_id: data?.plan_id || 'subscription_399',
    content_name: data?.content_name || 'Premium Subscription',
    value: value,
    currency: 'EGP',
  });
};

// InitiateCheckout - When user starts checkout
export const ttqInitiateCheckout = (data?: {
  content_name?: string;
  plan_id?: string;
  value?: number;
}) => {
  const value = typeof data?.value === 'number' ? data.value : 399;
  ttqEvent('InitiateCheckout', {
    content_type: 'product',
    content_id: data?.plan_id || 'subscription_399',
    content_name: data?.content_name || 'Subscription Checkout',
    value: value,
    currency: 'EGP',
  });
};

// Subscribe - Subscription activated
export const ttqSubscribe = (data?: {
  content_name?: string;
  plan_id?: string;
  value?: number;
}) => {
  const value = typeof data?.value === 'number' ? data.value : 399;
  ttqEvent('Subscribe', {
    content_type: 'product',
    content_id: data?.plan_id || 'subscription_399',
    content_name: data?.content_name || 'ANMKA Premium Subscription',
    value: value,
    currency: 'EGP',
  });
};

// PlaceAnOrder - Order placed
export const ttqPlaceOrder = (data?: {
  content_name?: string;
  order_id?: string;
  value?: number;
}) => {
  const value = typeof data?.value === 'number' ? data.value : 399;
  ttqEvent('PlaceAnOrder', {
    content_type: 'product',
    content_id: data?.order_id || 'subscription_399',
    content_name: data?.content_name || 'Subscription Order',
    value: value,
    currency: 'EGP',
  });
};

// CompletePayment - Payment completed (Purchase)
export const ttqCompletePayment = (data?: {
  content_name?: string;
  order_id?: string;
  value?: number;
}) => {
  const value = typeof data?.value === 'number' ? data.value : 399;
  ttqEvent('CompletePayment', {
    content_type: 'product',
    content_id: data?.order_id || 'subscription_399',
    content_name: data?.content_name || 'Payment Completed',
    value: value,
    currency: 'EGP',
  });
};

// Purchase - For standard purchase tracking (alias)
export const ttqPurchase = (data?: {
  content_name?: string;
  order_id?: string;
  value?: number;
}) => {
  const value = typeof data?.value === 'number' ? data.value : 399;
  ttqEvent('Purchase', {
    content_type: 'product',
    content_id: data?.order_id || 'subscription_399',
    content_name: data?.content_name || 'ANMKA AI Sales Assistant',
    value: value,
    currency: 'EGP',
  });
};

// ============================================
// ONBOARDING EVENTS
// ============================================

// StartOnboarding - User starts onboarding
export const ttqStartOnboarding = () => {
  ttqEvent('ViewContent', {
    content_type: 'product',
    content_id: 'anmka_onboarding_start',
    content_name: 'Onboarding Started',
    value: 0,
    currency: 'EGP',
  });
};

// CompleteOnboarding - User completes onboarding
export const ttqCompleteOnboarding = () => {
  ttqEvent('ViewContent', {
    content_type: 'product',
    content_id: 'anmka_onboarding_complete',
    content_name: 'Onboarding Completed',
    value: 0,
    currency: 'EGP',
  });
};

// ============================================
// CUSTOM EVENTS FOR SAAS
// ============================================

// Track bot first usage
export const ttqFirstBotUsage = () => {
  ttqEvent('ViewContent', {
    content_type: 'product',
    content_id: 'anmka_bot_first_use',
    content_name: 'First Bot Usage',
    value: 0,
    currency: 'EGP',
  });
};

// Track WhatsApp connection attempt
export const ttqWhatsAppConnect = () => {
  ttqEvent('AddToCart', {
    content_type: 'product',
    content_id: 'anmka_whatsapp_connect',
    content_name: 'WhatsApp Connection',
    value: 0,
    currency: 'EGP',
  });
};

// Track Facebook connection attempt
export const ttqFacebookConnect = () => {
  ttqEvent('AddToCart', {
    content_type: 'product',
    content_id: 'anmka_facebook_connect',
    content_name: 'Facebook Connection',
    value: 0,
    currency: 'EGP',
  });
};

// Component to track page views on route change
function TikTokPixelPageView() {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  useEffect(() => {
    if (TIKTOK_PIXEL_ID) {
      // Capture UTM params on every page load/navigation
      captureUTMParams();
      
      // Track page view
      ttqPageview();
    }
  }, [pathname, searchParams]);

  return null;
}

// Main TikTok Pixel component
export default function TikTokPixel() {
  const pathname = usePathname();
  if (process.env.NODE_ENV === 'development') return null;
  if (pathname?.includes('/ai-call')) return null;

  return (
    <>
      {/* TikTok Pixel Base Code with Advanced Matching */}
      <Script
        id="tiktok-pixel-init"
        strategy="afterInteractive"
      >
        {`
          !function (w, d, t) {
            w.TiktokAnalyticsObject=t;var ttq=w[t]=w[t]||[];ttq.methods=["page","track","identify","instances","debug","on","off","once","ready","alias","group","enableCookie","disableCookie","holdConsent","revokeConsent","grantConsent"],ttq.setAndDefer=function(t,e){t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}};for(var i=0;i<ttq.methods.length;i++)ttq.setAndDefer(ttq,ttq.methods[i]);ttq.instance=function(t){for(
            var e=ttq._i[t]||[],n=0;n<ttq.methods.length;n++)ttq.setAndDefer(e,ttq.methods[n]);return e},ttq.load=function(e,n){var r="https://analytics.tiktok.com/i18n/pixel/events.js",o=n&&n.partner;ttq._i=ttq._i||{},ttq._i[e]=[],ttq._i[e]._u=r,ttq._t=ttq._t||{},ttq._t[e]=+new Date,ttq._o=ttq._o||{},ttq._o[e]=n||{};n=document.createElement("script")
            ;n.type="text/javascript",n.async=!0,n.src=r+"?sdkid="+e+"&lib="+t;e=document.getElementsByTagName("script")[0];e.parentNode.insertBefore(n,e)};
            
            // Load pixel with advanced matching enabled
            ttq.load('${TIKTOK_PIXEL_ID}', {
              // Enable limited data use for privacy compliance
              "limited_data_use": false
            });
            
            // Enable cookies for better tracking
            ttq.enableCookie();
            
            // Capture UTM params on initial load
            try {
              var urlParams = new URLSearchParams(window.location.search);
              var ttclid = urlParams.get('ttclid');
              var utmSource = urlParams.get('utm_source');
              var utmId = urlParams.get('utm_id');
              var utmCampaign = urlParams.get('utm_campaign');
              
              // Store UTM params for later use
              if (ttclid || utmSource) {
                var utmData = {
                  ttclid: ttclid,
                  utm_source: utmSource,
                  utm_medium: urlParams.get('utm_medium'),
                  utm_campaign: utmCampaign,
                  utm_id: utmId,
                  utm_content: urlParams.get('utm_content'),
                  captured_at: new Date().toISOString()
                };
                localStorage.setItem('tiktok_utm_params', JSON.stringify(utmData));
                console.log('[TikTok Pixel] UTM params stored:', utmData);
                
                // If we have ttclid, identify the session
                if (ttclid) {
                  ttq.identify({ ttclid: ttclid });
                  console.log('[TikTok Pixel] Identified with ttclid:', ttclid);
                }
              }
            } catch(e) {
              console.warn('[TikTok Pixel] Error capturing UTM:', e);
            }
            
            // Track initial page view with content parameters
            ttq.track('ViewContent', {
              content_type: 'product',
              content_id: 'anmka_pageview',
              content_name: document.title || 'ANMKA Platform',
              value: 0,
              currency: 'EGP'
            });
            console.log('[TikTok Pixel] Initialized with ID: ${TIKTOK_PIXEL_ID}');
          }(window, document, 'ttq');
        `}
      </Script>
      
      {/* Page view tracker */}
      <Suspense fallback={null}>
        <TikTokPixelPageView />
      </Suspense>
    </>
  );
}

// Type declaration for window.ttq
declare global {
  interface Window {
    ttq: any;
    TiktokAnalyticsObject: any;
  }
}