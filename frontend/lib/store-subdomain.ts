/**
 * متاجر إلكترونية على نمط: {slug}.{suffix}
 * محلي: NEXT_PUBLIC_STORE_SUBDOMAIN_SUFFIX=e.localhost + NEXT_PUBLIC_STORE_PUBLIC_PORT=3000
 * إنتاج: NEXT_PUBLIC_STORE_SUBDOMAIN_SUFFIX=e.anmka.com (بدون port)
 *
 * بدون env: في development الافتراضي e.localhost حتى لا يظهر e.anmka.com محلياً؛
 * في production الافتراضي e.anmka.com.
 */

function defaultStoreSubdomainSuffix(): string {
  return process.env.NODE_ENV === 'development' ? 'e.localhost' : 'e.anmka.com';
}

export const STORE_SUBDOMAIN_SUFFIX =
  process.env.NEXT_PUBLIC_STORE_SUBDOMAIN_SUFFIX || defaultStoreSubdomainSuffix();

/** المنفذ في الروابط (للتطوير)، مثال: 3000 */
const STORE_PORT = process.env.NEXT_PUBLIC_STORE_PUBLIC_PORT?.trim() || '';

/** استخدم http للمتاجر محلياً إذا حدّدت 1 أو في development */
function useHttpForStore(): boolean {
  if (process.env.NEXT_PUBLIC_STORE_FORCE_HTTPS === '1') return false;
  if (process.env.NEXT_PUBLIC_STORE_USE_HTTP === '1') return true;
  return process.env.NODE_ENV === 'development';
}

/** اسم المضيف فقط: mystore.e.localhost */
export function getStoreHostname(slug: string): string {
  return `${slug}.${STORE_SUBDOMAIN_SUFFIX}`;
}

/** نص يُعرض للمستخدم: mystore.e.anmka.com */
export function getStoreDomainLabel(slug: string): string {
  return getStoreHostname(slug);
}

/** رابط المتجر الكامل */
export function getStorePublicUrl(slug: string): string {
  const proto = useHttpForStore() ? 'http' : 'https';
  const host = getStoreHostname(slug);
  const port =
    STORE_PORT && !['80', '443'].includes(STORE_PORT) ? `:${STORE_PORT}` : '';
  return `${proto}://${host}${port}`;
}

/** هوست لوحة التحكم/البناء على نفس نمط الـ subdomain (builder.e.localhost) */
export function getBuilderStoreHost(): string {
  const explicit = process.env.NEXT_PUBLIC_STORE_BUILDER_HOST?.trim();
  if (explicit) return explicit;
  return `builder.${STORE_SUBDOMAIN_SUFFIX}`;
}
