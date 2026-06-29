import type { Metadata, Viewport } from 'next';
import { Inter, Cairo } from 'next/font/google';
import './globals.css';
import { Providers } from '@/components/providers';
import { AppToaster } from '@/components/app-toaster';
import FacebookPixel from '@/components/facebook-pixel';
import TikTokPixel from '@/components/tiktok-pixel';
import Script from 'next/script';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' });
const cairo = Cairo({ subsets: ['arabic', 'latin'], variable: '--font-cairo' });

// تطبيق تفاعلي بالكامل (لوحة تحكم SaaS) — نتجنّب الـ prerender الستاتيكي وقت البناء
// لأنه يعلّق توليد الصفحات. كل المسارات تُعرض ديناميكياً عند الطلب.
export const dynamic = 'force-dynamic';

const BP = process.env.NEXT_PUBLIC_BASE_PATH || '/saas-chatbot';
const BP_NORM = BP.endsWith('/') ? BP.slice(0, -1) : BP;
const SITE_ORIGIN =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '') || 'https://nova.anmka.com';
const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || `${SITE_ORIGIN}${BP_NORM}`
).replace(/\/$/, '');
const FAVICON_URL = `${SITE_URL}/nova-logo.png`;

// Comprehensive SEO Metadata
export const metadata: Metadata = {
  metadataBase: new URL(`${SITE_URL}/`),
  
  // Primary Meta Tags
  title: {
    default: 'Nova - المساعد الصوتي الذكي للمطاعم والمحلات | AI Voice Assistant for Restaurants & Shops',
    template: '%s | Nova'
  },
  description: 'نوفا منصة SaaS تمنح المطاعم والمحلات مساعداً صوتياً بالذكاء الاصطناعي — إجابات، طلبات، وقاعدة معرفة. Nova gives restaurants and shops an AI voice assistant for answers, orders, and knowledge.',
  
  // Keywords in multiple languages
  keywords: [
    'Nova', 'نوفا', 'Nova AI', 'Nova voice assistant',
    'AI voice assistant', 'restaurant AI', 'retail AI', 'voice ordering',
    'SaaS for restaurants', 'SaaS for shops', 'Arabic voice AI',
    'مساعد صوتي', 'ذكاء اصطناعي للمطاعم', 'ذكاء اصطناعي للمحلات',
    'طلبات بالصوت', 'قاعدة المعرفة', 'مساعد ذكي'
  ],
  
  // Authors
  authors: [
    { name: 'Nova', url: 'https://workflow.anmka.com' }
  ],
  creator: 'Nova',
  publisher: 'Nova',
  
  // Format Detection
  formatDetection: {
    email: false,
    address: false,
    telephone: false,
  },
  
  // Icons — مسارات مطلقة تشمل basePath (مسارات /… تُحلّ من جذر الدومين لا من basePath)
  icons: {
    icon: [{ url: FAVICON_URL, type: 'image/png' }],
    apple: [{ url: FAVICON_URL, type: 'image/png' }],
    shortcut: FAVICON_URL,
  },

  manifest: `${SITE_URL}/manifest.json`,
  
  // Open Graph
  openGraph: {
    type: 'website',
    locale: 'ar_EG',
    alternateLocale: ['en_US', 'ar_SA', 'ar_AE'],
    url: 'https://workflow.anmka.com',
    siteName: 'Nova - AI Voice Assistant for Restaurants & Shops',
    title: 'Nova - المساعد الصوتي الذكي للمطاعم والمحلات',
    description: 'مساعد صوتي بالذكاء الاصطناعي للمطاعم والمحلات. AI voice assistant for restaurants and retail shops.',
    images: [
      {
        url: '/og-image.png',
        width: 1200,
        height: 630,
        alt: 'Nova - AI Voice Assistant',
        type: 'image/png',
      },
      {
        url: '/logo.png',
        width: 512,
        height: 512,
        alt: 'Nova Logo',
        type: 'image/png',
      }
    ],
  },
  
  // Twitter Card
  twitter: {
    card: 'summary_large_image',
    title: 'Nova - AI Voice Assistant | نوفا',
    description: 'مساعد صوتي ذكي للمطاعم والمحلات. AI voice assistant for restaurants and shops.',
    images: ['/og-image.png'],
    creator: '@flomers',
    site: '@flomers',
  },
  
  // Robots
  robots: {
    index: true,
    follow: true,
    nocache: false,
    googleBot: {
      index: true,
      follow: true,
      noimageindex: false,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  
  // Verification
  verification: {
    google: 'your-google-verification-code',
    // Add your verification codes here
  },
  
  // Alternates for multi-language
  alternates: {
    canonical: 'https://workflow.anmka.com',
    languages: {
      'en': 'https://workflow.anmka.com',
      'ar': 'https://workflow.anmka.com',
      'ar-EG': 'https://workflow.anmka.com',
      'ar-SA': 'https://workflow.anmka.com',
    },
  },
  
  // Category
  category: 'technology',
  
  // Classification
  classification: 'AI, Voice Assistant, SaaS, Restaurants, Retail',
  
  // Other
  other: {
    'mobile-web-app-capable': 'yes',
    'apple-mobile-web-app-capable': 'yes',
    'apple-mobile-web-app-status-bar-style': 'black-translucent',
    'msapplication-TileColor': '#2563eb',
    'theme-color': '#2563eb',
  },
};

// Viewport configuration
export const viewport: Viewport = {
    width: 'device-width',
    initialScale: 1,
    maximumScale: 5,
  userScalable: true,
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#2563eb' },
    { media: '(prefers-color-scheme: dark)', color: '#1e3a5f' },
  ],
};

// JSON-LD Structured Data
const jsonLd = {
  '@context': 'https://schema.org',
  '@graph': [
    // Organization
    {
      '@type': 'Organization',
      '@id': 'https://workflow.anmka.com/#organization',
      name: 'Nova',
      alternateName: ['نوفا', 'Nova AI', 'Nova Voice Assistant'],
      url: 'https://workflow.anmka.com',
      logo: {
        '@type': 'ImageObject',
        url: 'https://workflow.anmka.com/nova-logo.png',
        width: 512,
        height: 512,
      },
      description: 'AI voice assistant SaaS for restaurants and retail shops | مساعد صوتي ذكي للمطاعم والمحلات',
      sameAs: [],
      contactPoint: {
        '@type': 'ContactPoint',
        telephone: '+20-111-000-0000',
        contactType: 'customer service',
        availableLanguage: ['Arabic', 'English'],
        areaServed: ['EG', 'SA', 'AE', 'KW', 'QA', 'BH', 'OM', 'JO', 'LB', 'IQ'],
      },
    },
    // Website
    {
      '@type': 'WebSite',
      '@id': 'https://workflow.anmka.com/#website',
      url: 'https://workflow.anmka.com',
      name: 'Nova - AI Voice Assistant for Restaurants & Shops',
      alternateName: 'نوفا - المساعد الصوتي الذكي للمطاعم والمحلات',
      description: 'AI voice assistant for restaurants and shops',
      publisher: {
        '@id': 'https://workflow.anmka.com/#organization',
      },
      inLanguage: ['ar', 'en'],
      potentialAction: {
        '@type': 'SearchAction',
        target: {
          '@type': 'EntryPoint',
          urlTemplate: 'https://workflow.anmka.com/search?q={search_term_string}',
        },
        'query-input': 'required name=search_term_string',
      },
    },
    // Software Application
    {
      '@type': 'SoftwareApplication',
      '@id': 'https://workflow.anmka.com/#software',
      name: 'Anmka AI Chatbot',
      alternateName: ['أنمكا شات بوت', 'Anmka Bot Builder'],
      applicationCategory: 'BusinessApplication',
      applicationSubCategory: 'Customer Service Software',
      operatingSystem: 'Web',
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'USD',
        description: 'Free trial available - 2 days + 100 messages',
      },
      aggregateRating: {
        '@type': 'AggregateRating',
        ratingValue: '4.9',
        ratingCount: '250',
        bestRating: '5',
        worstRating: '1',
      },
      featureList: [
        'WhatsApp Integration',
        'Facebook Messenger Integration',
        'AI-Powered Responses',
        'Automated Order Taking',
        'Multi-language Support',
        'Voice Messages',
        '24/7 Availability',
        'Analytics Dashboard',
        'Product Catalog',
        'Customer Management',
      ],
    },
    // FAQ
    {
      '@type': 'FAQPage',
      '@id': 'https://workflow.anmka.com/#faq',
      mainEntity: [
        {
          '@type': 'Question',
          name: 'What is Anmka AI Chatbot?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'Anmka is an AI-powered chatbot platform that automates customer service, sales, and order management on WhatsApp and Facebook Messenger. It works 24/7 and speaks multiple languages including Arabic.',
          },
        },
        {
          '@type': 'Question',
          name: 'ما هو أنمكا للذكاء الاصطناعي؟',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'أنمكا هو منصة شات بوت مدعومة بالذكاء الاصطناعي تعمل على أتمتة خدمة العملاء والمبيعات وإدارة الطلبات على واتساب وفيسبوك ماسنجر. يعمل على مدار الساعة ويدعم اللغة العربية.',
          },
        },
        {
          '@type': 'Question',
          name: 'How does the AI chatbot work?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'Our AI chatbot uses advanced natural language processing (NLP) and machine learning to understand customer messages and provide intelligent, contextual responses. It can handle product inquiries, take orders, and manage customer conversations automatically.',
          },
        },
        {
          '@type': 'Question',
          name: 'إزاي الشات بوت بيشتغل؟',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'الشات بوت بتاعنا بيستخدم تقنيات معالجة اللغة الطبيعية والذكاء الاصطناعي عشان يفهم رسايل العملاء ويرد عليهم ردود ذكية. بيقدر يرد على استفسارات المنتجات، ياخد الطلبات، ويدير المحادثات تلقائياً.',
          },
        },
        {
          '@type': 'Question',
          name: 'Is there a free trial?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'Yes! Anmka offers a free 2-day trial with 100 free messages. No credit card required. Start building your AI chatbot today!',
          },
        },
        {
          '@type': 'Question',
          name: 'في تجربة مجانية؟',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'أيوه! أنمكا بيقدم تجربة مجانية يومين مع 100 رسالة مجانية. من غير بطاقة ائتمان. ابدأ ببناء الشات بوت بتاعك النهارده!',
          },
        },
      ],
    },
    // Product
    {
      '@type': 'Product',
      '@id': 'https://workflow.anmka.com/#product',
      name: 'Anmka AI Chatbot Platform',
      description: 'AI-powered chatbot platform for WhatsApp and Facebook automation',
      brand: {
        '@type': 'Brand',
        name: 'Anmka',
      },
      offers: {
        '@type': 'AggregateOffer',
        lowPrice: '0',
        highPrice: '299',
        priceCurrency: 'USD',
        offerCount: '4',
        availability: 'https://schema.org/InStock',
      },
      aggregateRating: {
        '@type': 'AggregateRating',
        ratingValue: '4.9',
        reviewCount: '250',
      },
    },
    // Service
    {
      '@type': 'Service',
      '@id': 'https://workflow.anmka.com/#service',
      serviceType: 'AI Chatbot Development',
      provider: {
        '@id': 'https://workflow.anmka.com/#organization',
      },
      areaServed: {
        '@type': 'GeoCircle',
        geoMidpoint: {
          '@type': 'GeoCoordinates',
          latitude: 30.0444,
          longitude: 31.2357,
        },
        geoRadius: '5000',
      },
      hasOfferCatalog: {
        '@type': 'OfferCatalog',
        name: 'AI Chatbot Services',
        itemListElement: [
          {
            '@type': 'Offer',
            itemOffered: {
              '@type': 'Service',
              name: 'WhatsApp Chatbot',
              description: 'AI chatbot for WhatsApp Business',
            },
          },
          {
            '@type': 'Offer',
            itemOffered: {
              '@type': 'Service',
              name: 'Facebook Messenger Bot',
              description: 'AI chatbot for Facebook Messenger',
            },
          },
          {
            '@type': 'Offer',
            itemOffered: {
              '@type': 'Service',
              name: 'Order Management',
              description: 'Automated order taking and management',
            },
          },
        ],
      },
    },
  ],
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <head>
        {/* Preconnect to important origins */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        
        {/* DNS Prefetch */}
        <link rel="dns-prefetch" href="https://www.googletagmanager.com" />
        <link rel="dns-prefetch" href="https://www.google-analytics.com" />

        {/* Favicon — مسار صريح تحت basePath */}
        <link rel="icon" href={`${BP_NORM}/nova-logo.png`} type="image/png" />
        <link rel="shortcut icon" href={`${BP_NORM}/nova-logo.png`} />
        <link rel="apple-touch-icon" href={`${BP_NORM}/nova-logo.png`} />
        
        {/* Canonical */}
        <link rel="canonical" href="https://workflow.anmka.com" />
        
        {/* Alternate Languages */}
        <link rel="alternate" hrefLang="ar" href="https://workflow.anmka.com" />
        <link rel="alternate" hrefLang="en" href="https://workflow.anmka.com" />
        <link rel="alternate" hrefLang="ar-EG" href="https://workflow.anmka.com" />
        <link rel="alternate" hrefLang="ar-SA" href="https://workflow.anmka.com" />
        <link rel="alternate" hrefLang="x-default" href="https://workflow.anmka.com" />
        
        {/* JSON-LD Structured Data */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      </head>
      <body className={`${inter.variable} ${cairo.variable} font-sans antialiased`}>
        <FacebookPixel />
        <TikTokPixel />
        {/* Visitor Tracking */}
        <Script
          id="visitor-tracking"
          strategy="afterInteractive"
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                if (window.location.pathname.includes('/ai-call')) return;
                const API_URL = '${process.env.NEXT_PUBLIC_API_URL || 'https://workflow.anmka.com/chatbot-api'}/api/v1/visitors/track';
                
                // Get or create session ID
                function getSessionId() {
                  let sessionId = localStorage.getItem('visitor_session');
                  if (!sessionId) {
                    sessionId = 'visitor_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
                    localStorage.setItem('visitor_session', sessionId);
                  }
                  return sessionId;
                }
                
                // Track visitor
                function trackVisitor() {
                  try {
                    fetch(API_URL, {
                      method: 'POST',
                      headers: {
                        'Content-Type': 'application/json',
                      },
                      body: JSON.stringify({
                        sessionId: getSessionId(),
                        path: window.location.pathname,
                        referer: document.referrer,
                      }),
                      credentials: 'include',
                    }).catch(() => {
                      // Silently fail
                    });
                  } catch (e) {
                    // Silently fail
                  }
                }
                
                // Track on page load
                if (document.readyState === 'complete') {
                  trackVisitor();
                } else {
                  window.addEventListener('load', trackVisitor);
                }
                
                // Track on route change (for Next.js)
                if (typeof window !== 'undefined' && window.history) {
                  const originalPushState = window.history.pushState;
                  window.history.pushState = function() {
                    originalPushState.apply(window.history, arguments);
                    setTimeout(trackVisitor, 100);
                  };
                  
                  window.addEventListener('popstate', function() {
                    setTimeout(trackVisitor, 100);
                  });
                }
              })();
            `,
          }}
        />
        {/* Disable PWA install prompt */}
        <script
          dangerouslySetInnerHTML={{
            __html: `
              if (typeof window !== 'undefined') {
                window.addEventListener('beforeinstallprompt', function(e) {
                  e.preventDefault();
                  e.stopImmediatePropagation();
                  return false;
                }, { capture: true });
              }
            `,
          }}
        />
        <Providers>
          {children}
          <AppToaster />
        </Providers>
      </body>
    </html>
  );
}
