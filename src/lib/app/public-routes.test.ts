import { describe, expect, it } from 'vitest';
import { isPublicAppRoute, isExternalAuthCallback } from './public-routes';

describe('App public routes', () => {
  it.each(['/', '/maintenance', '/maintenance/', '/login', '/register', '/activate', '/forgot-password', '/reset-password', '/verify-email', '/verify-email-change', '/two-factor', '/privacy', '/privacy/', '/pages/[locale]/[slug]', '/register/', '/google-login/callback', '/google-login/callback/', '/facebook-login/callback', '/facebook-login/callback/'])('keeps %s outside the shell', (path) => {
    expect(isPublicAppRoute(path)).toBe(true);
  });
  it.each(['/dashboard', '/profile', '/future-module', '/privacy/private', '/pages/private', '/pages/fr/help/private', '/pages/[locale]/[slug]/private', '/google-login/private', '/facebook-login/private', '/facebook-login/callback-other', '/facebook-login/callback/other'])('protects %s with the shell', (path) => {
    expect(isPublicAppRoute(path)).toBe(false);
  });
});

describe('External authentication callback', () => {
  it.each(['/google-login/callback', '/google-login/callback/', '/facebook-login/callback', '/facebook-login/callback/'])('excludes tracking on %s', (path) => {
    expect(isExternalAuthCallback(path)).toBe(true);
  });
  it.each(['/login', '/profile', '/google-login/private', '/google-login/callback/other', '/facebook-login/private', '/facebook-login/callback/other', '/facebook-login/callback-other', '/other/callback'])('does not bypass the normal layout on %s', (path) => {
    expect(isExternalAuthCallback(path)).toBe(false);
  });
});
