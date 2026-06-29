'use client';

import Script from 'next/script';
import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, Suspense } from 'react';

// Facebook Pixel ID
export const FB_PIXEL_ID = process.env.NEXT_PUBLIC_FB_PIXEL_ID || '1311848817379211';

// Facebook Conversions API Access Token (for server-side tracking)
export const FB_ACCESS_TOKEN = process.env.FB_CONVERSIONS_API_TOKEN || '';

// UTM Storage Key for Facebook
const FB_UTM_STORAGE_KEY = 'fb_utm_params';

// Interface for UTM parameters
interface FBUTMParams {
  fbclid?: string;
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_id?: string;
  utm_content?: string;
  utm_term?: string;
  captured_at?: string;
}

// Capture and store UTM parameters from URL
export const captureFBUTMParams = (): FBUTMParams | null => {
  if (typeof window === 'undefined') return null;
  
  try {
    const urlParams = new URLSearchParams(window.location.search);
    const params: FBUTMParams = {};
    
    // Capture Facebook Click ID (most important for attribution)
    const fbclid = urlParams.get('fbclid');
    if (fbclid) params.fbclid = fbclid;
    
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
    
    // Only store if we have meaningful data (fbclid or utm_source)
    if (params.fbclid || params.utm_source) {
      params.captured_at = new Date().toISOString();
      localStorage.setItem(FB_UTM_STORAGE_KEY, JSON.stringify(params));
      console.log('[Facebook Pixel] UTM params captured:', params);
      return params;
    }
    
    return null;
  } catch (e) {
    console.warn('[Facebook Pixel] Error capturing UTM params:', e);
    return null;
  }
};

// Get stored UTM parameters
export const getStoredFBUTMParams = (): FBUTMParams | null => {
  if (typeof window === 'undefined') return null;
  
  try {
    const stored = localStorage.getItem(FB_UTM_STORAGE_KEY);
    if (stored) {
      return JSON.parse(stored);
    }
  } catch (e) {
    console.warn('[Facebook Pixel] Error reading stored UTM params:', e);
  }
  return null;
};

// Helper to ensure fbq is ready before firing events
const waitForFbq = (callback: () => void, maxAttempts = 30) => {
  let attempts = 0;
  const check = () => {
    if (typeof window !== 'undefined' && window.fbq) {
      callback();
    } else if (attempts < maxAttempts) {
      attempts++;
      setTimeout(check, 100);
    } else {
      console.warn('[Facebook Pixel] fbq not available after waiting');
    }
  };
  check();
};

// Initialize Facebook Pixel
export const pageview = () => {
  waitForFbq(() => {
    console.log('[Facebook Pixel] PageView');
    window.fbq('track', 'PageView');
  });
};

// Track specific events
export const event = (name: string, options = {}) => {
  waitForFbq(() => {
    console.log(`[Facebook Pixel] Event: ${name}`, options);
    window.fbq('track', name, options);
  });
};

// ============================================
// REGISTRATION & ONBOARDING EVENTS
// ============================================

// Track Lead event (for free trial registration)
export const trackLead = (data?: { 
  content_name?: string; 
  content_category?: string;
  value?: number;
  currency?: string;
}) => {
  event('Lead', {
    content_name: data?.content_name || 'Free Trial Registration',
    content_category: data?.content_category || 'Registration',
    value: data?.value || 0,
    currency: data?.currency || 'EGP',
  });
};

// Track Complete Registration event
export const trackCompleteRegistration = (data?: {
  content_name?: string;
  status?: string;
  value?: number;
  currency?: string;
}) => {
  event('CompleteRegistration', {
    content_name: data?.content_name || 'Free Trial',
    status: data?.status || 'completed',
    value: data?.value || 0,
    currency: data?.currency || 'EGP',
  });
};

// Track Start Trial event (custom event)
export const trackStartTrial = (data?: {
  trial_type?: string;
  value?: number;
}) => {
  event('StartTrial', {
    trial_type: data?.trial_type || 'free_trial',
    value: data?.value || 0,
    currency: 'EGP',
  });
};

// Contact - Lead capture
export const trackContact = (data?: {
  content_name?: string;
}) => {
  event('Contact', {
    content_name: data?.content_name || 'Lead Capture',
    value: 0,
    currency: 'EGP',
  });
};

// SubmitForm - Form submission
export const trackSubmitForm = (data?: {
  content_name?: string;
  form_type?: string;
}) => {
  event('SubmitApplication', {
    content_name: data?.content_name || 'Registration Form',
    form_type: data?.form_type || 'registration',
    value: 0,
    currency: 'EGP',
  });
};

// ============================================
// VIEW & ENGAGEMENT EVENTS
// ============================================

// Track View Content
export const trackViewContent = (data?: {
  content_name?: string;
  content_category?: string;
  content_type?: string;
  content_ids?: string[];
  value?: number;
}) => {
  event('ViewContent', {
    content_name: data?.content_name || '',
    content_category: data?.content_category || '',
    content_type: data?.content_type || 'product',
    content_ids: data?.content_ids || ['anmka_platform'],
    value: data?.value || 0,
    currency: 'EGP',
  });
};

// ClickButton - CTA clicks (custom event)
export const trackClickButton = (data?: {
  content_name?: string;
  button_id?: string;
}) => {
  event('ClickButton', {
    content_name: data?.content_name || 'CTA Button',
    button_id: data?.button_id || 'anmka_cta',
    value: 0,
    currency: 'EGP',
  });
};

// ============================================
// SUBSCRIPTION & PURCHASE EVENTS
// ============================================

// AddToCart - When user selects a plan
export const trackAddToCart = (data?: {
  content_name?: string;
  content_ids?: string[];
  content_type?: string;
  value?: number;
  currency?: string;
}) => {
  const value = typeof data?.value === 'number' ? data.value : 399;
  event('AddToCart', {
    content_name: data?.content_name || 'Premium Subscription',
    content_ids: data?.content_ids || ['subscription_399'],
    content_type: data?.content_type || 'product',
    value: value,
    currency: data?.currency || 'EGP',
  });
};

// InitiateCheckout - When user starts checkout
export const trackInitiateCheckout = (data?: {
  content_name?: string;
  content_ids?: string[];
  content_type?: string;
  num_items?: number;
  value?: number;
  currency?: string;
}) => {
  const value = typeof data?.value === 'number' ? data.value : 399;
  event('InitiateCheckout', {
    content_name: data?.content_name || 'Subscription Checkout',
    content_ids: data?.content_ids || ['subscription_399'],
    content_type: data?.content_type || 'product',
    num_items: data?.num_items || 1,
    value: value,
    currency: data?.currency || 'EGP',
  });
};

// Subscribe - Subscription activated (Standard Facebook Event)
export const trackSubscribe = (data?: {
  content_name?: string;
  content_ids?: string[];
  value?: number;
  currency?: string;
  predicted_ltv?: number;
}) => {
  const value = typeof data?.value === 'number' ? data.value : 399;
  event('Subscribe', {
    content_name: data?.content_name || 'ANMKA Premium Subscription',
    content_ids: data?.content_ids || ['subscription_399'],
    value: value,
    currency: data?.currency || 'EGP',
    predicted_ltv: data?.predicted_ltv || value * 12, // Estimate yearly value
  });
};

// Purchase - Payment completed (Main conversion event for sales campaigns)
export const trackPurchase = (data?: {
  content_name?: string;
  content_ids?: string[];
  content_type?: string;
  num_items?: number;
  value?: number;
  currency?: string;
}) => {
  const value = typeof data?.value === 'number' ? data.value : 399;
  event('Purchase', {
    content_name: data?.content_name || 'ANMKA AI Sales Assistant',
    content_ids: data?.content_ids || ['subscription_399'],
    content_type: data?.content_type || 'product',
    num_items: data?.num_items || 1,
    value: value,
    currency: data?.currency || 'EGP',
  });
};

// CompletePayment - Payment completed (alias for Purchase)
export const trackCompletePayment = (data?: {
  content_name?: string;
  order_id?: string;
  value?: number;
  currency?: string;
}) => {
  const value = typeof data?.value === 'number' ? data.value : 399;
  event('Purchase', {
    content_name: data?.content_name || 'Payment Completed',
    content_ids: [data?.order_id || 'subscription_399'],
    content_type: 'product',
    num_items: 1,
    value: value,
    currency: data?.currency || 'EGP',
  });
};

// ============================================
// ONBOARDING EVENTS
// ============================================

// StartOnboarding - User starts onboarding
export const trackStartOnboarding = () => {
  event('ViewContent', {
    content_name: 'Onboarding Started',
    content_category: 'Onboarding',
    content_type: 'product',
    content_ids: ['anmka_onboarding_start'],
    value: 0,
    currency: 'EGP',
  });
};

// CompleteOnboarding - User completes onboarding
export const trackCompleteOnboarding = () => {
  event('ViewContent', {
    content_name: 'Onboarding Completed',
    content_category: 'Onboarding',
    content_type: 'product',
    content_ids: ['anmka_onboarding_complete'],
    value: 0,
    currency: 'EGP',
  });
};

// ============================================
// CUSTOM EVENTS FOR SAAS
// ============================================

// Track bot first usage
export const trackFirstBotUsage = () => {
  event('ViewContent', {
    content_name: 'First Bot Usage',
    content_category: 'Engagement',
    content_type: 'product',
    content_ids: ['anmka_bot_first_use'],
    value: 0,
    currency: 'EGP',
  });
};

// Track WhatsApp connection attempt
export const trackWhatsAppConnect = () => {
  event('AddToCart', {
    content_name: 'WhatsApp Connection',
    content_ids: ['anmka_whatsapp_connect'],
    content_type: 'product',
    value: 0,
    currency: 'EGP',
  });
};

// Track Facebook connection attempt
export const trackFacebookConnect = () => {
  event('AddToCart', {
    content_name: 'Facebook Connection',
    content_ids: ['anmka_facebook_connect'],
    content_type: 'product',
    value: 0,
    currency: 'EGP',
  });
};

// Component to track page views on route change
function FacebookPixelPageView() {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  useEffect(() => {
    if (FB_PIXEL_ID) {
      // Capture UTM params on every page load/navigation
      captureFBUTMParams();
      
      // Track page view
      pageview();
    }
  }, [pathname, searchParams]);

  return null;
}

// Main Facebook Pixel component
export default function FacebookPixel() {
  const pathname = usePathname();
  if (process.env.NODE_ENV === 'development') return null;
  if (pathname?.includes('/ai-call')) return null;

  return (
    <>
      {/* Facebook Pixel Base Code with Advanced Matching */}
      <Script
        id="fb-pixel-init"
        strategy="afterInteractive"
      >
        {`
          !function(f,b,e,v,n,t,s)
          {if(f.fbq)return;n=f.fbq=function(){n.callMethod?
          n.callMethod.apply(n,arguments):n.queue.push(arguments)};
          if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
          n.queue=[];t=b.createElement(e);t.async=!0;
          t.src=v;s=b.getElementsByTagName(e)[0];
          s.parentNode.insertBefore(t,s)}(window, document,'script',
          'https://connect.facebook.net/en_US/fbevents.js');
          
          // Initialize Facebook Pixel
          fbq('init', '${FB_PIXEL_ID}');
          
          // Capture UTM params on initial load
          try {
            var urlParams = new URLSearchParams(window.location.search);
            var fbclid = urlParams.get('fbclid');
            var utmSource = urlParams.get('utm_source');
            var utmId = urlParams.get('utm_id');
            var utmCampaign = urlParams.get('utm_campaign');
            
            // Store UTM params for later use
            if (fbclid || utmSource) {
              var utmData = {
                fbclid: fbclid,
                utm_source: utmSource,
                utm_medium: urlParams.get('utm_medium'),
                utm_campaign: utmCampaign,
                utm_id: utmId,
                utm_content: urlParams.get('utm_content'),
                captured_at: new Date().toISOString()
              };
              localStorage.setItem('fb_utm_params', JSON.stringify(utmData));
              console.log('[Facebook Pixel] UTM params stored:', utmData);
            }
          } catch(e) {
            console.warn('[Facebook Pixel] Error capturing UTM:', e);
          }
          
          // Track initial page view
          fbq('track', 'PageView');
          console.log('[Facebook Pixel] Initialized with ID: ${FB_PIXEL_ID}');
        `}
      </Script>
      
      {/* NoScript fallback */}
      <noscript>
        <img
          height="1"
          width="1"
          style={{ display: 'none' }}
          src={`https://www.facebook.com/tr?id=${FB_PIXEL_ID}&ev=PageView&noscript=1`}
          alt=""
        />
      </noscript>
      
      {/* Page view tracker */}
      <Suspense fallback={null}>
        <FacebookPixelPageView />
      </Suspense>
    </>
  );
}

// Type declaration for window.fbq
declare global {
  interface Window {
    fbq: any;
    _fbq: any;
  }
}








