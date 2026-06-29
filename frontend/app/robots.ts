import { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  const baseUrl = 'https://workflow.anmka.com';

  return {
    rules: [
      // Default rule for all bots
      {
        userAgent: '*',
        allow: '/',
        disallow: [
          '/dashboard/',
          '/api/',
          '/_next/',
          '/private/',
          '*.json$',
          '/admin/',
        ],
      },
      // Google bot - maximum crawling
      {
        userAgent: 'Googlebot',
        allow: [
          '/',
          '/auth/login',
          '/auth/register',
          '/catalog/',
          '/*.css$',
          '/*.js$',
        ],
        disallow: [
          '/dashboard/',
          '/api/',
          '/admin/',
        ],
      },
      // Google Images
      {
        userAgent: 'Googlebot-Image',
        allow: [
          '/*.png$',
          '/*.jpg$',
          '/*.jpeg$',
          '/*.gif$',
          '/*.webp$',
          '/*.svg$',
        ],
        disallow: ['/dashboard/', '/api/'],
      },
      // Bing bot
      {
        userAgent: 'Bingbot',
        allow: '/',
        disallow: ['/dashboard/', '/api/', '/admin/'],
      },
      // Yandex
      {
        userAgent: 'Yandex',
        allow: '/',
        disallow: ['/dashboard/', '/api/', '/admin/'],
      },
      // Baidu
      {
        userAgent: 'Baiduspider',
        allow: '/',
        disallow: ['/dashboard/', '/api/', '/admin/'],
      },
      // DuckDuckGo
      {
        userAgent: 'DuckDuckBot',
        allow: '/',
        disallow: ['/dashboard/', '/api/', '/admin/'],
      },
      // Facebook
      {
        userAgent: 'facebookexternalhit',
        allow: '/',
      },
      // Twitter
      {
        userAgent: 'Twitterbot',
        allow: '/',
      },
      // LinkedIn
      {
        userAgent: 'LinkedInBot',
        allow: '/',
      },
      // WhatsApp
      {
        userAgent: 'WhatsApp',
        allow: '/',
      },
      // Telegram
      {
        userAgent: 'TelegramBot',
        allow: '/',
      },
      // Slack
      {
        userAgent: 'Slackbot',
        allow: '/',
      },
      // Bad bots - block completely
      {
        userAgent: 'AhrefsBot',
        disallow: '/',
      },
      {
        userAgent: 'SemrushBot',
        disallow: '/',
      },
      {
        userAgent: 'MJ12bot',
        disallow: '/',
      },
      {
        userAgent: 'DotBot',
        disallow: '/',
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
    host: baseUrl,
  };
}
