/** Public routes must remain accessible before an App session exists. */
export function isPublicAppRoute(path: string): boolean {
  return ['/', '/maintenance', '/login', '/register', '/activate', '/forgot-password', '/reset-password', '/verify-email', '/verify-email-change', '/two-factor', '/privacy', '/pages/[locale]/[slug]'].includes(path.replace(/\/$/, '') || '/') || isExternalAuthCallback(path);
}

/** OAuth callbacks must never mount third-party tracking before consuming their URL. */
export function isExternalAuthCallback(path: string): boolean {
  return ['/google-login/callback', '/facebook-login/callback'].includes(path.replace(/\/$/, ''));
}
