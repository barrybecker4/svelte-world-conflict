/**
 * Session cookie parsing and lifecycle
 */

import type { AuthConfig, AuthContext, HandlerResult, User, Entitlement } from '../../shared';
import type { AuthKV } from './AuthStorage';
import { AuthStorage } from './AuthStorage';
import { isEntitlementActive } from './entitlement';
import { signValue, verifySignature } from './crypto';

export function parseCookieHeader(cookieHeader: string | null, name: string): string | null {
    if (!cookieHeader) return null;
    for (const part of cookieHeader.split(';')) {
        const [k, ...rest] = part.trim().split('=');
        if (k === name) {
            return decodeURIComponent(rest.join('='));
        }
    }
    return null;
}

export function buildSessionCookie(
    sessionId: string,
    signature: string,
    config: AuthConfig,
    maxAgeSeconds: number
): string {
    const value = `${sessionId}.${signature}`;
    const secure = config.appBaseUrl.startsWith('https') ? '; Secure' : '';
    const domain =
        config.cookieDomain && config.cookieDomain.trim()
            ? `; Domain=${config.cookieDomain.trim()}`
            : '';
    return `${config.cookieName}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}${secure}${domain}`;
}

export function buildClearSessionCookie(config: AuthConfig): string {
    const secure = config.appBaseUrl.startsWith('https') ? '; Secure' : '';
    const domain =
        config.cookieDomain && config.cookieDomain.trim()
            ? `; Domain=${config.cookieDomain.trim()}`
            : '';
    return `${config.cookieName}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}${domain}`;
}

export async function parseSessionFromRequest(
    request: Request,
    kv: AuthKV,
    config: AuthConfig,
    signingSecret: string
): Promise<{ sessionId: string; userId: string } | null> {
    const raw = parseCookieHeader(request.headers.get('Cookie'), config.cookieName);
    if (!raw) return null;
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

export async function createSignedSession(
    kv: AuthKV,
    userId: string,
    config: AuthConfig,
    signingSecret: string
): Promise<{ sessionId: string; cookie: string }> {
    const storage = new AuthStorage(kv);
    const { sessionId } = await storage.createSession(userId, config.sessionTtlSeconds);
    const signature = await signValue(sessionId, signingSecret);
    const cookie = buildSessionCookie(sessionId, signature, config, config.sessionTtlSeconds);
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
    return {
        status: 200,
        body: { success: true },
        headers: { 'Set-Cookie': buildClearSessionCookie(config) }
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
