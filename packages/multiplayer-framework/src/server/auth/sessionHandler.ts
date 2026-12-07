/**
 * Session cookie parsing and lifecycle (SSO + legacy dual-read)
 */

import type { AuthConfig, AuthContext, HandlerResult, User, Entitlement } from '../../shared';
import type { AuthKV } from './AuthStorage';
import { AuthStorage } from './AuthStorage';
import { isEntitlementActive } from './entitlement';
import { signValue, verifySignature } from './crypto';

/** Every value for `name`. Browsers send host-only and Domain cookies with the same name together. */
export function parseAllCookieValues(cookieHeader: string | null, name: string): string[] {
    if (!cookieHeader) return [];
    const values: string[] = [];
    for (const part of cookieHeader.split(';')) {
        const [k, ...rest] = part.trim().split('=');
        if (k !== name) continue;
        try {
            values.push(decodeURIComponent(rest.join('=')));
        } catch {
            // Skip a malformed cookie and keep looking.
        }
    }
    return values;
}

export function parseCookieHeader(cookieHeader: string | null, name: string): string | null {
    return parseAllCookieValues(cookieHeader, name)[0] ?? null;
}

/**
 * Production https responses must set Secure even when AUTH_APP_BASE_URL was left at the
 * localhost default. Http localhost stays non-Secure so local wrangler can store the cookie.
 */
export function sessionCookieIsSecure(config: AuthConfig, request?: Request): boolean {
    if (request) {
        try {
            const url = new URL(request.url);
            const host = url.hostname;
            const local = host === 'localhost' || host === '127.0.0.1' || host.endsWith('.localhost');
            if (url.protocol === 'http:' && local) return false;
            if (url.protocol === 'https:') return true;
        } catch {
            // Fall through to appBaseUrl.
        }
    }
    return config.appBaseUrl.startsWith('https');
}

function cookieDomainAttr(config: AuthConfig): string {
    return config.cookieDomain && config.cookieDomain.trim() ? `; Domain=${config.cookieDomain.trim()}` : '';
}

export function buildSessionCookie(
    sessionId: string,
    signature: string,
    config: AuthConfig,
    maxAgeSeconds: number,
    request?: Request
): string {
    const value = `${sessionId}.${signature}`;
    const secure = sessionCookieIsSecure(config, request) ? '; Secure' : '';
    return `${config.cookieName}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}${secure}${cookieDomainAttr(config)}`;
}

export function buildClearSessionCookie(config: AuthConfig, options?: { secure?: boolean }): string {
    const secure = options?.secure ?? config.appBaseUrl.startsWith('https');
    const secureAttr = secure ? '; Secure' : '';
    return `${config.cookieName}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secureAttr}${cookieDomainAttr(config)}`;
}

/**
 * Clear primary + legacy cookies, host-only and Domain, Secure and not.
 * A non-Secure Set-Cookie cannot evict a Secure cookie (and the reverse), so both are required.
 * Host-only leftovers on one game otherwise shadow the shared Domain SSO cookie.
 */
export function buildClearSessionCookies(config: AuthConfig): string[] {
    const names = [config.cookieName, ...(config.legacyCookieNames ?? [])];
    const unique = [...new Set(names.filter(Boolean))];
    const cookies: string[] = [];
    for (const cookieName of unique) {
        const domains: Array<string | undefined> = [undefined];
        if (config.cookieDomain?.trim()) domains.push(config.cookieDomain);
        for (const cookieDomain of domains) {
            const scoped = { ...config, cookieName, cookieDomain };
            cookies.push(buildClearSessionCookie(scoped, { secure: false }));
            cookies.push(buildClearSessionCookie(scoped, { secure: true }));
        }
    }
    return cookies;
}

/** Apply HandlerResult cookie fields onto a Headers instance (supports multiple Set-Cookie). */
export function appendSetCookieHeaders(headers: Headers, result: HandlerResult): void {
    if (result.headers) {
        for (const [k, v] of Object.entries(result.headers)) {
            if (k.toLowerCase() === 'set-cookie') {
                headers.append('Set-Cookie', v);
            } else {
                headers.set(k, v);
            }
        }
    }
    for (const cookie of result.setCookies ?? []) {
        headers.append('Set-Cookie', cookie);
    }
}

async function parseOneSessionCookie(
    raw: string,
    kv: AuthKV,
    signingSecret: string
): Promise<{ sessionId: string; userId: string } | null> {
    const dot = raw.lastIndexOf('.');
    if (dot <= 0) return null;
    const sessionId = raw.slice(0, dot);
    const signature = raw.slice(dot + 1);
    const valid = await verifySignature(sessionId, signature, signingSecret);
    if (!valid) return null;

    const storage = new AuthStorage(kv);
    const session = await storage.getSession(sessionId);
    if (!session || session.expiresAt < Date.now()) {
        return null;
    }
    return { sessionId, userId: session.userId };
}

function sessionCookieNames(config: AuthConfig): string[] {
    return [config.cookieName, ...(config.legacyCookieNames ?? [])].filter(Boolean);
}

export async function parseSessionFromRequest(
    request: Request,
    kv: AuthKV,
    config: AuthConfig,
    signingSecret: string
): Promise<{ sessionId: string; userId: string } | null> {
    const cookieHeader = request.headers.get('Cookie');
    for (const name of sessionCookieNames(config)) {
        for (const raw of parseAllCookieValues(cookieHeader, name)) {
            if (!raw) continue;
            const parsed = await parseOneSessionCookie(raw, kv, signingSecret);
            if (parsed) return parsed;
        }
    }
    return null;
}

/**
 * Reissue the current session on `cookieDomain` and drop the host-only copy.
 * A host-only cookie on account.barrybecker4.org is not sent to a game subdomain,
 * so /login accepts the session and the game sends the browser back.
 */
export async function sharedSessionCookies(
    request: Request,
    kv: AuthKV,
    config: AuthConfig,
    signingSecret: string
): Promise<string[]> {
    if (!config.cookieDomain?.trim() || !signingSecret) return [];
    const session = await parseSessionFromRequest(request, kv, config, signingSecret);
    if (!session) return [];
    const signature = await signValue(session.sessionId, signingSecret);
    const shared = buildSessionCookie(session.sessionId, signature, config, config.sessionTtlSeconds, request);
    const hostOnly = { ...config, cookieDomain: undefined };
    return [
        shared,
        buildClearSessionCookie(hostOnly, { secure: true }),
        buildClearSessionCookie(hostOnly, { secure: false })
    ];
}

export async function createSignedSession(
    kv: AuthKV,
    userId: string,
    config: AuthConfig,
    signingSecret: string,
    request?: Request
): Promise<{ sessionId: string; cookie: string }> {
    const storage = new AuthStorage(kv);
    const { sessionId } = await storage.createSession(userId, config.sessionTtlSeconds);
    const signature = await signValue(sessionId, signingSecret);
    const cookie = buildSessionCookie(sessionId, signature, config, config.sessionTtlSeconds, request);
    return { sessionId, cookie };
}

export async function getAuthContext(
    request: Request,
    kv: AuthKV | undefined,
    config: AuthConfig,
    env: Record<string, unknown>
): Promise<AuthContext> {
    const empty: AuthContext = { user: null, entitlement: null, isEntitled: false };
    if (!kv) return empty;

    const secret = env.SESSION_SIGNING_SECRET as string | undefined;
    if (!secret) return empty;

    const session = await parseSessionFromRequest(request, kv, config, secret);
    if (!session) return empty;

    const storage = new AuthStorage(kv);
    const user = await storage.getUser(session.userId);
    if (!user) return empty;

    const entitlement = await storage.getEntitlement(user.id);
    const isEntitled = isEntitlementActive(user, entitlement, config);
    return { user, entitlement, isEntitled };
}

export async function handleLogout(
    request: Request,
    kv: AuthKV | undefined,
    config: AuthConfig,
    env: Record<string, unknown>
): Promise<HandlerResult> {
    if (!kv) {
        return { status: 503, body: { error: 'Auth storage not configured' } };
    }
    const secret = env.SESSION_SIGNING_SECRET as string | undefined;
    if (secret) {
        const session = await parseSessionFromRequest(request, kv, config, secret);
        if (session) {
            const storage = new AuthStorage(kv);
            await storage.deleteSession(session.sessionId);
        }
    }
    const clearCookies = buildClearSessionCookies(config);
    return {
        status: 200,
        body: { success: true },
        setCookies: clearCookies
    };
}

export function authContextToMeBody(ctx: AuthContext): Record<string, unknown> {
    return {
        user: ctx.user
            ? {
                  id: ctx.user.id,
                  email: ctx.user.email,
                  emailVerified: !!ctx.user.emailVerifiedAt,
                  displayName: ctx.user.displayName,
                  newsletterOptIn: !!ctx.user.newsletterOptInAt
              }
            : null,
        entitlement: ctx.entitlement,
        isEntitled: ctx.isEntitled
    };
}

export async function requireAuthUser(
    request: Request,
    kv: AuthKV | undefined,
    config: AuthConfig,
    env: Record<string, unknown>
): Promise<{ user: User; entitlement: Entitlement | null } | null> {
    const ctx = await getAuthContext(request, kv, config, env);
    if (!ctx.user) return null;
    return { user: ctx.user, entitlement: ctx.entitlement };
}
