import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./client')>();
  return { ...actual, api: vi.fn() };
});
import { api, ApiError } from './client';

const mock = vi.mocked(api);
const tokens = { access_token: 'a'.repeat(43), expires_at: '2099-01-01T00:00:00+00:00', token_type: 'Bearer' } as const;
const identity = { id: 7, context: 'app' };
const prefix = '/apiopen/auth/browser/';
let session: typeof import('./session');

beforeEach(async () => {
  vi.resetAllMocks();
  vi.resetModules();
  session = await import('./session');
});

describe('App browser session', () => {
  it('restores a fresh document with only the HttpOnly cookie', async () => {
    mock.mockResolvedValueOnce(tokens).mockResolvedValueOnce(identity);
    expect(await session.currentApp()).toEqual(identity);
    expect(mock).toHaveBeenNthCalledWith(1, prefix + 'refresh', { method: 'POST', credentials: 'include' });
    expect(mock).toHaveBeenNthCalledWith(2, '/api/auth/me', { accessToken: tokens.access_token });
  });

  it('logs in, uses only a Bearer for modules, and revokes on logout', async () => {
    mock.mockResolvedValueOnce(tokens).mockResolvedValueOnce(identity);
    expect(await session.loginApp('user@example.test', 'password')).toEqual(identity);
    expect(mock).toHaveBeenNthCalledWith(1, prefix + 'login', { method: 'POST', credentials: 'include', body: JSON.stringify({ email: 'user@example.test', password: 'password' }) });
    mock.mockResolvedValueOnce({ data: [1, 2] });
    expect(await session.appApi('/api/users')).toEqual({ data: [1, 2] });
    expect(mock).toHaveBeenLastCalledWith('/api/users', { credentials: 'omit', accessToken: tokens.access_token });
    mock.mockResolvedValueOnce(undefined);
    await session.logoutApp();
    expect(mock).toHaveBeenLastCalledWith(prefix + 'logout', { method: 'POST', credentials: 'include' });
    expect(await session.currentApp()).toBeNull();
  });

  it('shares a single refresh between concurrent callers', async () => {
    const deferred = Promise.withResolvers<typeof tokens>();
    mock.mockResolvedValueOnce(deferred.promise);
    const first = session.currentApp();
    const second = session.currentApp();
    deferred.resolve(tokens);
    mock.mockResolvedValue(identity);
    expect(await Promise.all([first, second])).toEqual([identity, identity]);
    expect(mock.mock.calls.filter(([path]) => path === prefix + 'refresh')).toHaveLength(1);
  });

  it('rotates expiring access without a JS refresh token', async () => {
    mock.mockResolvedValueOnce({ ...tokens, expires_at: new Date(Date.now() + 1_000).toISOString() }).mockResolvedValueOnce(identity);
    await session.loginApp('user@example.test', 'password');
    const renewed = { ...tokens, access_token: 'c'.repeat(43) };
    mock.mockResolvedValueOnce(renewed).mockResolvedValueOnce(identity);
    expect(await session.currentApp()).toEqual(identity);
    expect(mock).toHaveBeenCalledWith(prefix + 'refresh', { method: 'POST', credentials: 'include' });
    expect(mock).toHaveBeenLastCalledWith('/api/auth/me', { accessToken: renewed.access_token });
  });

  it('rejects an invalid cookie and stops repeated restoration in this document', async () => {
    mock.mockRejectedValueOnce(new ApiError('Invalid', 401, 'invalid_session'));
    expect(await session.currentApp()).toBeNull();
    expect(await session.currentApp()).toBeNull();
    expect(mock).toHaveBeenCalledTimes(1);
  });

  it.each([null, { ...tokens, refresh_token: 'leak' }, { ...tokens, refresh_expires_at: '2099-01-01' }, { ...tokens, expires_at: '2000-01-01' }])('rejects malformed or exposed access credentials: %j', async (bad) => {
    mock.mockResolvedValueOnce(bad).mockResolvedValueOnce(undefined);
    await expect(session.loginApp('user@example.test', 'password')).rejects.toThrow('Invalid authentication response');
    expect(mock).toHaveBeenLastCalledWith(prefix + 'logout', { method: 'POST', credentials: 'include' });
    expect(await session.currentApp()).toBeNull();
  });

  it.each([null, { id: 7, context: 'bo' }])('rejects an invalid App identity: %j', async (bad) => {
    mock.mockResolvedValueOnce(tokens).mockResolvedValueOnce(bad).mockResolvedValueOnce(undefined);
    await expect(session.loginApp('user@example.test', 'password')).rejects.toThrow('Invalid App identity');
    expect(mock).toHaveBeenLastCalledWith(prefix + 'logout', { method: 'POST', credentials: 'include' });
    expect(await session.currentApp()).toBeNull();
  });

  it('waits for a pending refresh before revoking the cookie and discards its response', async () => {
    const deferred = Promise.withResolvers<typeof tokens>();
    mock.mockResolvedValueOnce(deferred.promise).mockResolvedValueOnce(undefined);
    const current = session.currentApp();
    const logout = session.logoutApp();
    deferred.resolve(tokens);
    expect(await current).toBeNull();
    await logout;
    expect(mock.mock.calls.map(([path]) => path)).toEqual([prefix + 'refresh', prefix + 'logout']);
    expect(await session.currentApp()).toBeNull();
  });

  it('waits for a pending login before revoking its cookie', async () => {
    const deferred = Promise.withResolvers<typeof tokens>();
    const started = Promise.withResolvers<void>();
    mock.mockImplementationOnce(() => { started.resolve(); return deferred.promise; }).mockResolvedValueOnce(undefined);
    const login = session.loginApp('user@example.test', 'password');
    const rejected = expect(login).rejects.toThrow('superseded');
    await started.promise;
    const logout = session.logoutApp();
    deferred.resolve(tokens);
    await rejected;
    await logout;
    expect(mock.mock.calls.map(([path]) => path)).toEqual([prefix + 'login', prefix + 'logout']);
  });

  it('does not restore an old session while a 2FA challenge is pending', async () => {
    const challenge = { second_factor_required: true, challenge: 'b'.repeat(43), challenge_expires_at: '2099-01-01T00:00:00Z', enrollment_required: false };
    mock.mockResolvedValueOnce(challenge);
    await expect(session.loginApp('user@example.test', 'password')).rejects.toBeInstanceOf(session.SecondFactorRequired);
    expect(await session.currentApp()).toBeNull();
    expect(session.pendingAppSecondFactor()).toEqual(challenge);
    mock.mockResolvedValueOnce({ ...tokens, recovery_codes: ['one'] }).mockResolvedValueOnce(identity);
    expect(await session.completeAppSecondFactor('123456')).toEqual(['one']);
    expect(session.pendingAppSecondFactor()).toBeNull();
    expect(mock).toHaveBeenCalledWith(prefix + 'second-factor', { method: 'POST', credentials: 'include', body: JSON.stringify({ challenge: challenge.challenge, code: '123456' }) });
  });

  it('rejects cookie injection, public paths and injected bearer headers', async () => {
    await expect(session.appApi('/api/users', { credentials: 'include' })).rejects.toThrow('authenticated App path');
    await expect(session.appApi('/apiopen/users')).rejects.toThrow('authenticated App path');
    await expect(session.appApi('/api/users', { public: true })).rejects.toThrow('authenticated App path');
    await expect(session.appApi('/api/users', { accessToken: 'injected' })).rejects.toThrow('authenticated App path');
    await expect(session.appApi('/api/users', { headers: { Authorization: 'Bearer injected' } })).rejects.toThrow('authenticated App path');
    expect(mock).not.toHaveBeenCalled();
  });

  it('invalidates the session on a module 401', async () => {
    mock.mockResolvedValueOnce(tokens).mockResolvedValueOnce(identity);
    await session.loginApp('user@example.test', 'password');
    mock.mockRejectedValueOnce(new ApiError('Unauthorized', 401));
    await expect(session.appApi('/api/users')).rejects.toMatchObject({ status: 401 });
    expect(await session.currentApp()).toBeNull();
  });

  it('uses the same browser session for an external provider', async () => {
    mock.mockResolvedValueOnce(tokens).mockResolvedValueOnce(identity);
    const state = 's'.repeat(43), proof = 'p'.repeat(43);
    expect(await session.loginExternalApp('google', 'authorization-code', state, proof)).toEqual(identity);
    expect(mock).toHaveBeenNthCalledWith(1, prefix + 'external/google', {
      method: 'POST', credentials: 'include',
      body: JSON.stringify({ code: 'authorization-code', state, browser_proof: proof })
    });
    expect(mock).toHaveBeenNthCalledWith(2, '/api/auth/me', { accessToken: tokens.access_token });
  });

  it('rejects invalid provider paths and incomplete external proofs before network', async () => {
    const state = 's'.repeat(43), proof = 'p'.repeat(43);
    await expect(session.loginExternalApp('../refresh', 'code', state, proof)).rejects.toThrow('Invalid external');
    await expect(session.loginExternalApp('google', '', state, proof)).rejects.toThrow('Invalid external');
    await expect(session.loginExternalApp('google', 'code', 'invalid', proof)).rejects.toThrow('Invalid external');
    await expect(session.loginExternalApp('google', 'code', state, 'invalid')).rejects.toThrow('Invalid external');
    expect(mock).not.toHaveBeenCalled();
  });

  it('routes an external challenge through native 2FA without restoring a previous session', async () => {
    const challenge = { second_factor_required: true, challenge: 'b'.repeat(43), challenge_expires_at: '2099-01-01T00:00:00Z', enrollment_required: false };
    mock.mockResolvedValueOnce(challenge);
    await expect(session.loginExternalApp('google', 'code', 's'.repeat(43), 'p'.repeat(43))).rejects.toBeInstanceOf(session.SecondFactorRequired);
    expect(await session.currentApp()).toBeNull();
    expect(session.pendingAppSecondFactor()).toEqual(challenge);
    mock.mockResolvedValueOnce(tokens).mockResolvedValueOnce(identity);
    expect(await session.completeAppSecondFactor('123456')).toEqual([]);
    expect(session.pendingAppSecondFactor()).toBeNull();
    expect(mock.mock.calls.map(([path]) => path)).toEqual([prefix + 'external/google', prefix + 'second-factor', '/api/auth/me']);
  });

  it('discards a superseded external login response and revokes its cookie', async () => {
    const deferred = Promise.withResolvers<typeof tokens>();
    const started = Promise.withResolvers<void>();
    mock.mockImplementationOnce(() => { started.resolve(); return deferred.promise; }).mockResolvedValueOnce(undefined);
    const login = session.loginExternalApp('google', 'code', 's'.repeat(43), 'p'.repeat(43));
    const rejected = expect(login).rejects.toThrow('superseded');
    await started.promise;
    const logout = session.logoutApp();
    deferred.resolve(tokens);
    await rejected;
    await logout;
    expect(mock.mock.calls.map(([path]) => path)).toEqual([prefix + 'external/google', prefix + 'logout']);
    expect(await session.currentApp()).toBeNull();
  });
});

describe('Native App private binary transport', () => {
    const binary = { maxBytes: 1024, mimeType: 'image/png' };
    it('uses the existing App Bearer with no refresh cookie and forwards cancellation', async () => {
        mock.mockResolvedValueOnce(tokens).mockResolvedValueOnce(identity);
        await session.loginApp('user@example.test', 'password');
        const blob = new Blob(['data'], { type: 'image/png' });
        const signal = new AbortController().signal;
        mock.mockResolvedValueOnce(blob);
        expect(await session.appApiBlob('/api/example/document', binary, {signal, uiLang: 'fr'})).toBe(blob);
        expect(mock).toHaveBeenLastCalledWith('/api/example/document', expect.objectContaining({
            method: 'GET', binary, signal, uiLang: 'fr', credentials: 'omit', accessToken: tokens.access_token
        }));
    });
    it('rejects other contexts and ambiguous paths before authentication', async () => {
        for (const path of ['/apibo/example', '/apiopen/example', '/api/../apibo/example',
            '/api/%2e%2e/example', '/api/example%2ffile', '/api/example%5cfile',
            '/api/example#fragment', '/api/example'+String.fromCharCode(10)]) {
            await expect(session.appApiBlob(path, binary)).rejects.toMatchObject({code: 'binary_invalidOptions'});
        }
        expect(mock).not.toHaveBeenCalled();
    });
    it('discards late binary bytes after logout, without restoring the session', async () => {
        mock.mockResolvedValueOnce(tokens).mockResolvedValueOnce(identity);
        await session.loginApp('user@example.test', 'password');
        const deferred = Promise.withResolvers<Blob>();
        const started = Promise.withResolvers<void>();
        mock.mockImplementationOnce(() => { started.resolve(); return deferred.promise; }).mockResolvedValueOnce(undefined);
        const pending = session.appApiBlob('/api/example/document', binary);
        const rejected = expect(pending).rejects.toMatchObject({status: 401, code: 'unauthorized'});
        await started.promise;
        await session.logoutApp();
        deferred.resolve(new Blob(['data'], {type: 'image/png'}));
        await rejected;
        expect(await session.currentApp()).toBeNull();
    });
});
