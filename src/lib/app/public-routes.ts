/** Public routes must remain accessible before an App session exists. */
export function isPublicAppRoute(path: string): boolean {
  return ['/', '/login', '/register', '/activate', '/forgot-password', '/reset-password', '/verify-email', '/verify-email-change', '/two-factor', '/privacy', '/google-login/callback'].includes(path.replace(/\/$/, '') || '/');
}

/** OAuth callbacks must never mount third-party tracking before consuming their URL. */
export function isExternalAuthCallback(path: string): boolean {
  return path.replace(/\/$/, '') === '/google-login/callback';
}
