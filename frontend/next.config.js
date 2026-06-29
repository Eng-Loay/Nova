/** @type {import('next').NextConfig} */
const basePath =
  process.env.NEXT_PUBLIC_BASE_PATH !== undefined
    ? process.env.NEXT_PUBLIC_BASE_PATH
    : '/saas-chatbot';

const nextConfig = {
  ...(basePath ? { basePath } : {}),
  staticPageGenerationTimeout: 600,
  // لا تضبط assetPrefix بنفس قيمة basePath — يُسبب تعارضاً ومسارات _next خاطئة (404) في التطوير.
  // الأصول تُخدم تلقائياً تحت basePath.
  reactStrictMode: true,
  trailingSlash: false,
  images: {
    // Hostname allowlist (any port) — fixes next/image for http://127.0.0.1:5055/uploads/...
    domains: ['127.0.0.1', 'localhost'],
    remotePatterns: [
      { protocol: 'https', hostname: '**' },
      { protocol: 'http', hostname: '127.0.0.1', pathname: '/**' },
      { protocol: 'http', hostname: 'localhost', pathname: '/**' },
    ],
  },
  // Use default build ID (based on file content hash) for better caching
  // Removed custom generateBuildId to prevent chunk loading errors
  // Immutable caching for static assets — production only (dev + immutable breaks HMR/chunks)
  async headers() {
    const noStore = [{ key: 'Cache-Control', value: 'no-store, no-cache, must-revalidate' }];
    if (process.env.NODE_ENV !== 'production') {
      return [{ source: '/sw.js', headers: noStore }];
    }
    return [
      { source: '/sw.js', headers: noStore },
      {
        source: '/_next/static/chunks/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
      {
        source: '/_next/static/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
    ];
  },
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: `${process.env.NEXT_PUBLIC_API_URL || 'https://builder.anmka.com/saas-chatbot-api'}/api/:path*`,
      },
    ];
  },
  async redirects() {
    return [
      // Redirect /dashboard to /dashboard/overview
      {
        source: '/dashboard',
        destination: '/dashboard/overview',
        permanent: false,
      },
    ];
  },
};

module.exports = nextConfig;
