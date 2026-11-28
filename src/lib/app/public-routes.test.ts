import { describe, expect, it } from 'vitest';
import { isPublicAppRoute } from './public-routes';

describe('App public routes', () => {
  it.each(['/', '/login', '/register', '/activate', '/forgot-password', '/reset-password', '/verify-email', '/verify-email-change', '/two-factor', '/privacy', '/privacy/', '/register/'])('keeps %s outside the shell', (path) => {
    expect(isPublicAppRoute(path)).toBe(true);
  });
  it.each(['/dashboard', '/profile', '/future-module', '/privacy/private'])('protects %s with the shell', (path) => {
    expect(isPublicAppRoute(path)).toBe(false);
  });
});
