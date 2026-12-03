import { api, ApiError, type ApiRequestInit } from './client';
import { binaryError, type BinaryResponseOptions } from './binary';

export type AppIdentity = { id: number; context: 'app' };
type BrowserAccess = {
	access_token: string;
	expires_at: string;
	token_type: 'Bearer';
};

export type SecondFactorChallenge = {
	second_factor_required: true;
	challenge: string;
	challenge_expires_at: string;
	enrollment_required: boolean;
	totp_secret?: string;
	provisioning_uri?: string;
};
export class SecondFactorRequired extends Error {
	constructor() {
		super('Additional authentication required');
		this.name = 'SecondFactorRequired';
	}
}
let pendingSecondFactor: SecondFactorChallenge | null = null;
export function pendingAppSecondFactor(): SecondFactorChallenge | null {
	return pendingSecondFactor && Date.parse(pendingSecondFactor.challenge_expires_at) > Date.now()
		? pendingSecondFactor
		: null;
}
function validSecondFactor(value: unknown): value is SecondFactorChallenge {
	if (!value || typeof value !== 'object') return false;
	const data = value as Partial<SecondFactorChallenge>;
	return data.second_factor_required === true &&
		typeof data.challenge === 'string' && /^[A-Za-z0-9_-]{43}$/.test(data.challenge) &&
		typeof data.challenge_expires_at === 'string' &&
		Number.isFinite(Date.parse(data.challenge_expires_at)) &&
		Date.parse(data.challenge_expires_at) > Date.now() &&
		typeof data.enrollment_required === 'boolean';
}

let session: BrowserAccess | null = null;
let sessionGeneration = 0;
let pendingRefresh: { generation: number; promise: Promise<BrowserAccess | null> } | null = null;
let pendingOperation: Promise<unknown> | null = null;
// A fresh document may restore its cookie. Explicit logout or a rejected session
// closes the current document until the next explicit login.
let restoreAllowed = true;

function validAccess(value: unknown): value is BrowserAccess {
  if (!value || typeof value !== 'object') return false;
  const access = value as Partial<BrowserAccess>;
  return access.token_type === 'Bearer' &&
    typeof access.access_token === 'string' && /^[A-Za-z0-9_-]{43}$/.test(access.access_token) &&
    typeof access.expires_at === 'string' && Number.isFinite(Date.parse(access.expires_at)) &&
    Date.parse(access.expires_at) > Date.now() && !('refresh_token' in value) && !('refresh_expires_at' in value);
}
function validIdentity(value: AppIdentity | null): value is AppIdentity {
  return !!value && value.context === 'app' && Number.isInteger(value.id) && value.id > 0;
}
function closeSession(): void {
  session = null;
  restoreAllowed = false;
}

// Cookie-mutating requests in the same origin are serialized where Web Locks
// are available. The server remains responsible for atomic rotation and replay.
async function browserRequest<T>(operation: string, body?: object): Promise<T> {
  const send = () => api<T>('/apiopen/auth/browser/' + operation, {
    method: 'POST', credentials: 'include', ...(body ? { body: JSON.stringify(body) } : {})
  });
  if (typeof navigator !== 'undefined' && navigator.locks) {
    return navigator.locks.request('symsvel.app.browser-session', send);
  }
  return send();
}
async function renew(): Promise<BrowserAccess | null> {
  const generation = sessionGeneration;
  if (!restoreAllowed || pendingOperation || pendingAppSecondFactor()) return null;
  if (pendingRefresh?.generation === generation) return pendingRefresh.promise;
  const promise = (async (): Promise<BrowserAccess | null> => {
    try {
      const access = await browserRequest<unknown>('refresh');
      if (generation !== sessionGeneration) return null;
      if (!validAccess(access)) { closeSession(); return null; }
      session = access;
      return access;
    } catch {
      if (generation === sessionGeneration) closeSession();
      return null;
    }
  })();
  pendingRefresh = { generation, promise };
  try { return await promise; }
  finally { if (pendingRefresh?.promise === promise) pendingRefresh = null; }
}
async function accessTokens(): Promise<BrowserAccess | null> {
  if (!restoreAllowed || pendingOperation || pendingAppSecondFactor()) return null;
  const current = session;
  return current && Date.parse(current.expires_at) > Date.now() + 30_000 ? current : renew();
}
async function revokeCookie(): Promise<void> {
  try { await browserRequest<void>('logout'); }
  catch { /* Local session stays closed; server revocation requires connectivity. */ }
}

/** The refresh secret is never returned to or stored by JavaScript. */
export async function loginApp(email: string, password: string): Promise<AppIdentity> {
  return authenticateApp('login', { email, password });
}

/** Module-owned provider exchanges use exactly the native browser session flow. */
export async function loginExternalApp(provider: string, code: string, state: string, browserProof: string): Promise<AppIdentity> {
  if (!/^[a-z][a-z0-9-]{0,31}$/.test(provider) || !code || code.length > 4096 ||
    !/^[A-Za-z0-9_-]{43}$/.test(state) || !/^[A-Za-z0-9_-]{43}$/.test(browserProof)) {
    throw new Error('Invalid external authentication response');
  }
  return authenticateApp('external/' + provider, { code, state, browser_proof: browserProof });
}

async function authenticateApp(operationName: string, payload: object): Promise<AppIdentity> {
  const generation = ++sessionGeneration;
  const previous = [pendingOperation, pendingRefresh?.promise];
  closeSession();
  pendingSecondFactor = null;
  pendingRefresh = null;
  const operation = (async (): Promise<AppIdentity> => {
    await Promise.allSettled(previous);
    if (generation !== sessionGeneration) throw new Error('Authentication request superseded');
    const access = await browserRequest<unknown>(operationName, payload);
    if (generation !== sessionGeneration) throw new Error('Authentication request superseded');
    if (validSecondFactor(access)) {
      pendingSecondFactor = access;
      throw new SecondFactorRequired();
    }
    try {
      if (!validAccess(access)) throw new Error('Invalid authentication response');
      const identity = await api<AppIdentity>('/api/auth/me', { accessToken: access.access_token });
      if (generation !== sessionGeneration) throw new Error('Authentication request superseded');
      if (!validIdentity(identity)) throw new Error('Invalid App identity');
      session = access;
      restoreAllowed = true;
      return identity;
    } catch (error) {
      if (generation === sessionGeneration) { closeSession(); await revokeCookie(); }
      throw error;
    }
  })();
  pendingOperation = operation;
  try { return await operation; }
  finally { if (pendingOperation === operation) pendingOperation = null; }
}

/** Complete a single-use challenge with the same cookie transport. */
export async function completeAppSecondFactor(code: string): Promise<string[]> {
  const pending = pendingAppSecondFactor();
  if (!pending || pendingOperation) throw new Error('No active second-factor challenge.');
  const generation = sessionGeneration;
  const operation = (async (): Promise<string[]> => {
    const access = await browserRequest<BrowserAccess & { recovery_codes?: string[] }>('second-factor', { challenge: pending.challenge, code });
    if (generation !== sessionGeneration) throw new Error('Authentication request superseded');
    pendingSecondFactor = null;
    try {
      if (!validAccess(access)) throw new Error('Invalid second-factor response');
      const identity = await api<AppIdentity>('/api/auth/me', { accessToken: access.access_token });
      if (generation !== sessionGeneration || !validIdentity(identity)) throw new Error('Invalid App identity after 2FA');
      session = { access_token: access.access_token, expires_at: access.expires_at, token_type: 'Bearer' };
      restoreAllowed = true;
      return Array.isArray(access.recovery_codes) ? access.recovery_codes : [];
    } catch (error) {
      if (generation === sessionGeneration) { closeSession(); await revokeCookie(); }
      throw error;
    }
  })();
  pendingOperation = operation;
  try { return await operation; }
  finally { if (pendingOperation === operation) pendingOperation = null; }
}

export async function currentApp(): Promise<AppIdentity | null> {
  const generation = sessionGeneration;
  const current = await accessTokens();
  if (!current || generation !== sessionGeneration) return null;
  try {
    const identity = await api<AppIdentity>('/api/auth/me', { accessToken: current.access_token });
    if (generation !== sessionGeneration || session !== current) return null;
    if (!validIdentity(identity)) { closeSession(); return null; }
    return identity;
  } catch {
    if (generation === sessionGeneration && session === current) closeSession();
    return null;
  }
}

/** Wait for any old response to set its cookie before revoking it. */
export async function logoutApp(): Promise<void> {
  const generation = ++sessionGeneration;
  const previous = [pendingOperation, pendingRefresh?.promise];
  closeSession();
  pendingSecondFactor = null;
  pendingRefresh = null;
  const operation = (async () => {
    await Promise.allSettled(previous);
    if (generation === sessionGeneration) await revokeCookie();
  })();
  pendingOperation = operation;
  try { await operation; }
  finally { if (pendingOperation === operation) pendingOperation = null; }
}

/**
 * Authenticated App module requests. Never expose token handling to individual modules.
 * Refresh is shared with currentApp(); a failed authorization invalidates this session.
 */
export async function appApi<T>(path: string, init: ApiRequestInit = {}): Promise<T> {
	if (
		!path.startsWith('/api/') ||
		init.public ||
		init.accessToken ||
		init.credentials ||
		new Headers(init.headers).has('Authorization')
	) {
		throw new Error('appApi requires an authenticated App path');
	}
	const generation = sessionGeneration;
	const tokens = await accessTokens();
	if (!tokens || generation !== sessionGeneration) throw new ApiError('Authentication required.', 401, 'unauthorized');
	try {
		const result = await api<T>(path, {
			...init,
			credentials: 'omit',
			accessToken: tokens.access_token
		});
		if (generation !== sessionGeneration || session !== tokens) {
			throw new ApiError('Session changed.', 401, 'unauthorized');
		}
		return result;
	} catch (error) {
		if (
			error instanceof ApiError &&
			error.status === 401 &&
			generation === sessionGeneration &&
			session === tokens
		) {
			closeSession();
		}
		throw error;
	}
}

/** Bounded private binary GET through the existing authenticated App session. */
export function appApiBlob(
	path: string,
	binary: BinaryResponseOptions,
	options: Pick<ApiRequestInit, 'signal' | 'uiLang' | 'translationLang' | 'skipLocales'> = {}
): Promise<Blob> {
	const pathname = path.split('?', 1)[0];
	if (
		!pathname.startsWith('/api/') ||
		Array.from(path).some((character) => {
			const code = character.charCodeAt(0);
			return code <= 32 || code === 127;
		}) ||
		path.includes('\\') ||
		path.includes('#') ||
		/%(?:2f|5c|2e)/i.test(pathname) ||
		/(?:^|\/)\.{1,2}(?:\/|$)/.test(pathname)
	) {
		return Promise.reject(binaryError('invalidOptions', 400, options.uiLang));
	}
	return appApi<Blob>(path, {
		method: 'GET',
		binary,
		signal: options.signal,
		uiLang: options.uiLang,
		translationLang: options.translationLang,
		skipLocales: options.skipLocales
	});
}
