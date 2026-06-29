/**
 * روابط الواجهة العامة (كتالوج، إلخ) — تُضبط من env على السيرفر.
 *
 * PUBLIC_APP_URL = أصل التطبيق كاملاً بدون سلاش نهائي
 *   مثال محلي: http://localhost:3000/saas-chatbot
 *   إنتاج: https://builder.anmka.com/saas-chatbot
 *
 * أو يُجمَّع من FRONTEND_URL + FRONTEND_BASE_PATH
 */
import 'dotenv/config';

function trimEndSlash(s) {
  return s.replace(/\/+$/, '');
}

export function getPublicAppBase() {
  const direct = process.env.PUBLIC_APP_URL;
  if (direct) {
    return trimEndSlash(direct);
  }
  const front = trimEndSlash(process.env.FRONTEND_URL || 'https://workflow.anmka.com');
  const basePath = process.env.FRONTEND_BASE_PATH || '/saas-chatbot';
  const path = basePath.startsWith('/') ? basePath : `/${basePath}`;
  return `${front}${path}`;
}

/** رابط صفحة كتالوج عامة */
export function catalogPageUrl(slug, ...segments) {
  const base = getPublicAppBase();
  const extra = segments.filter(Boolean).join('/');
  return extra ? `${base}/catalog/${slug}/${extra}` : `${base}/catalog/${slug}`;
}
