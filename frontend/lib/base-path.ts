/** Must match `basePath` in next.config.js */
export const basePath =
  typeof process !== 'undefined' && process.env.NEXT_PUBLIC_BASE_PATH !== undefined
    ? process.env.NEXT_PUBLIC_BASE_PATH
    : '/saas-chatbot';

const BP = basePath.endsWith('/') ? basePath.slice(0, -1) : basePath;

/** Remove one leading basePath segment from a browser pathname. */
export function stripBasePath(pathname: string): string {
  // عند غياب basePath لا يوجد ما يُزال — تجنّب منطق يعتمد على startsWith('') دائم التحقق.
  if (!BP) return pathname || '/';
  if (pathname === BP || pathname === `${BP}/`) return '/';
  if (pathname.startsWith(`${BP}/`)) {
    return pathname.slice(BP.length) || '/';
  }
  return pathname;
}

/**
 * Normalize a post-login redirect or router target.
 * Strips duplicate basePath segments so router.push('/saas-chatbot/ai-call')
 * does not become /saas-chatbot/saas-chatbot/ai-call.
 */
export function normalizeAppRoute(path: string): string {
  const qIndex = path.indexOf('?');
  const query = qIndex >= 0 ? path.slice(qIndex) : '';
  let route = qIndex >= 0 ? path.slice(0, qIndex) : path;

  if (!route.startsWith('/')) route = `/${route}`;

  // بدون basePath لا حاجة لإزالة بادئة — وأيضاً نتفادى لوب لا نهائي لأن
  // startsWith('') يكون دائماً true و slice(0) لا يقصّر النص.
  if (BP) {
    while (route === BP || route.startsWith(`${BP}/`)) {
      route = route.slice(BP.length) || '/';
    }
  }

  return route + query;
}

/** Full browser path including basePath (for window.location.href). */
export function withBasePath(path: string): string {
  const route = normalizeAppRoute(path);
  return `${BP}${route.startsWith('/') ? route : `/${route}`}`;
}
