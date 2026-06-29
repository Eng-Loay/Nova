import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

import { basePath, normalizeAppRoute, stripBasePath } from '@/lib/base-path';
import { STORE_SUBDOMAIN_SUFFIX } from '@/lib/store-subdomain';

const BP = basePath.endsWith('/') ? basePath.slice(0, -1) : basePath;

/** مسار التطبيق الفعلي مع basePath (مثال: /saas-chatbot/catalog/...) */
function appPath(path: string): string {
  const p = path.startsWith('/') ? path : `/${path}`;
  return `${BP}${p}`;
}

const STORE_SUFFIX = STORE_SUBDOMAIN_SUFFIX;
const BUILDER_HOST =
  process.env.NEXT_PUBLIC_STORE_BUILDER_HOST?.trim() ||
  `builder.${STORE_SUFFIX}`;
const LEGACY_MAIN_DOMAIN =
  process.env.NEXT_PUBLIC_LEGACY_MAIN_DOMAIN || 'workflow.anmka.com';

/** يستخرج {slug, suffix} من الهوست حتى يعمل *.e.localhost حتى لو كان env مضبوطاً على الإنتاج */
function parseStoreSubdomain(hostname: string): {
  storeName: string;
  suffix: string;
} | null {
  const h = hostname.toLowerCase();
  if (h.endsWith('.e.localhost')) {
    const storeName = h.slice(0, -'.e.localhost'.length);
    if (storeName && storeName !== 'www' && storeName !== 'e') {
      return { storeName, suffix: 'e.localhost' };
    }
    return null;
  }
  const suf = STORE_SUFFIX;
  if (h.endsWith(`.${suf}`)) {
    const storeName = h.slice(0, -`.${suf}`.length);
    if (storeName && storeName !== 'www' && storeName !== 'e') {
      return { storeName, suffix: suf };
    }
  }
  return null;
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const hostHeader = request.headers.get('host') || '';
  const hostname = hostHeader.split(':')[0].toLowerCase();

  // /saas-chatbot/saas-chatbot/... → /saas-chatbot/... (duplicate basePath after login redirect)
  // عند غياب basePath يكون doublePrefix = '' فيتحقق الشرط لكل طلب — نتخطّاه تماماً.
  const doublePrefix = `${BP}${BP}`;
  if (BP && (pathname.startsWith(`${doublePrefix}/`) || pathname === doublePrefix)) {
    const url = request.nextUrl.clone();
    url.pathname = appPath(normalizeAppRoute(pathname));
    return NextResponse.redirect(url);
  }

  // تجاوز كامل لأصول Next والـ HMR (مع basePath يكون المسار /saas-chatbot/_next/...)
  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith(`${BP}/_next`)
  ) {
    return NextResponse.next();
  }

  if (hostHeader.includes(STORE_SUFFIX) || hostHeader.includes('e.localhost')) {
    console.log(`[Middleware] Host: ${hostHeader}, Pathname: ${pathname}`);
  }

  const parsed = hostname ? parseStoreSubdomain(hostname) : null;

  if (parsed) {
    if (
      hostname === BUILDER_HOST.toLowerCase() ||
      hostname === 'builder.e.localhost'
    ) {
      return NextResponse.next();
    }

    const { storeName } = parsed;

    if (storeName && storeName !== 'www' && storeName !== 'e') {
      const logicalPath = stripBasePath(pathname);

      if (
        logicalPath.startsWith('/_next') ||
        pathname.startsWith('/api') ||
        pathname.startsWith(`${BP}/api`) ||
        (logicalPath.includes('.') && !logicalPath.startsWith('/catalog/')) ||
        pathname.startsWith('/uploads')
      ) {
        return NextResponse.next();
      }

      if (logicalPath.startsWith(`/catalog/${storeName}`)) {
        return NextResponse.next();
      }

      const url = request.nextUrl.clone();

      if (logicalPath === '/' || logicalPath === '') {
        url.pathname = appPath(`/catalog/${storeName}`);
      } else if (logicalPath.startsWith('/product/')) {
        const productId = logicalPath.replace('/product/', '');
        url.pathname = appPath(`/catalog/${storeName}/${productId}`);
      } else if (
        logicalPath === '/about' ||
        logicalPath === '/contact' ||
        logicalPath === '/order-success'
      ) {
        url.pathname = appPath(`/catalog/${storeName}${logicalPath}`);
      } else if (logicalPath.startsWith('/catalog/')) {
        const pathParts = logicalPath.split('/');
        if (pathParts.length >= 3 && pathParts[2] !== storeName) {
          pathParts[2] = storeName;
          url.pathname = appPath(pathParts.join('/'));
        } else {
          return NextResponse.next();
        }
      } else {
        url.pathname = appPath(`/catalog/${storeName}${logicalPath}`);
      }

      return NextResponse.rewrite(url);
    }
  }

  const legacyRedirect =
    process.env.NEXT_PUBLIC_ENABLE_LEGACY_ANMKA_SUBDOMAIN_REDIRECT !== '0';
  if (
    legacyRedirect &&
    hostname &&
    hostname !== LEGACY_MAIN_DOMAIN &&
    hostname !== `www.${LEGACY_MAIN_DOMAIN}` &&
    hostname.endsWith('.anmka.com') &&
    !hostname.endsWith(`.${STORE_SUFFIX}`)
  ) {
    const hostParts = hostname.split('.');
    if (
      hostParts.length === 3 &&
      hostParts[0] !== 'www' &&
      hostParts[0] !== 'workflow' &&
      hostParts[0] !== 'e'
    ) {
      const storeName = hostParts[0];
      const newUrl = `https://${storeName}.${STORE_SUFFIX}${pathname}${request.nextUrl.search}`;
      return NextResponse.redirect(newUrl, 301);
    }
  }

  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/api') ||
    pathname.includes('.') ||
    pathname.startsWith('/uploads') ||
    pathname.startsWith('/store') ||
    pathname.startsWith('/catalog') ||
    pathname.startsWith('/website')
  ) {
    return NextResponse.next();
  }

  return NextResponse.next();
}

// لا نضع `matcher` هنا: في Next 14.0.4 أي `matcher` (حتى مع إضافة `'/'`) يمنع تشغيل الـ middleware على جذر النطاق الفرعي فيعيد 404.
// الاستثناءات تُعالَج في الأعلى (`/_next`، إلخ).
