/**
 * Magic-link email authentication handlers
 */

import { createEmailService } from '../email/emailService';
import { getEnv } from '../envLoader';
import { logger } from '../../shared';
import type { AuthConfig, HandlerResult } from '../../shared/auth/types';
import type { AuthKV } from './AuthStorage';
import { AuthStorage } from './AuthStorage';
import { randomToken, sha256Hex, isValidEmail, normalizeEmail } from './crypto';
import { createSignedSession, buildClearSessionCookie } from './sessionHandler';

export interface AuthPlatform {
    env?: Record<string, unknown> & { AUTH_KV?: AuthKV };
}

function getAuthKv(platform: AuthPlatform | undefined): AuthKV | undefined {
    const kv = platform?.env?.AUTH_KV;
    return kv as AuthKV | undefined;
}

function isLocalDevHostname(hostname: string): boolean {
    return hostname === 'localhost' || hostname === '127.0.0.1';
}

function isLocalDevBaseUrl(url: string): boolean {
    try {
        return isLocalDevHostname(new URL(url).hostname);
    } catch {
        return false;
    }
}

/**
 * Resolve the public app origin for magic-link URLs and post-verify redirects.
 * - Localhost requests always use the request origin (wrangler pages vs vite ports).
 * - Production requests use AUTH_APP_BASE_URL when set to a non-localhost URL.
 * - Otherwise production uses the request origin (avoids defaulting to localhost:5177).
 */
export function resolveAppBaseUrl(request: Request, config: AuthConfig): string {
    try {
        const { origin, hostname } = new URL(request.url);
        if (isLocalDevHostname(hostname)) {
            return origin;
        }
        const configured = config.appBaseUrl.replace(/\/$/, '');
        if (!isLocalDevBaseUrl(configured)) {
            return configured;
        }
        return origin;
    } catch {
        return config.appBaseUrl.replace(/\/$/, '');
    }
}

export async function handleRequestMagicLink(
    request: Request,
    platform: AuthPlatform | undefined,
    config: AuthConfig
): Promise<HandlerResult> {
    const kv = getAuthKv(platform);
    if (!kv) {
        return { status: 503, body: { error: 'Auth storage not configured' } };
    }

    try {
        const payload = (await request.json()) as { email?: string };
        const email = normalizeEmail(payload.email ?? '');
        if (!isValidEmail(email)) {
            return { status: 400, body: { error: 'Valid email is required' } };
        }

        const env = await getEnv(platform?.env);
        const ip = request.headers.get('CF-Connecting-IP') ?? request.headers.get('X-Forwarded-For') ?? 'unknown';
        const storage = new AuthStorage(kv);

        const emailOk = await storage.incrementRateLimit('magic-email', email, 3600, 5);
        const ipOk = await storage.incrementRateLimit('magic-ip', ip, 3600, 20);
        if (!emailOk || !ipOk) {
            return { status: 429, body: { error: 'Too many requests. Try again later.' } };
        }

        const user = await storage.findOrCreateUserByEmail(email);
        const token = randomToken(32);
        const tokenHash = await sha256Hex(token);
        await storage.saveMagicLink(tokenHash, user.id, config.magicLinkTtlSeconds);

        const baseUrl = resolveAppBaseUrl(request, config);
        const verifyUrl = `${baseUrl}/auth/verify?token=${encodeURIComponent(token)}`;
        const emailService = createEmailService({
            ...env,
            FEEDBACK_FROM_EMAIL: (env.AUTH_FROM_EMAIL as string) ?? (env.FEEDBACK_FROM_EMAIL as string)
        });

        if (emailService) {
            await emailService.sendEmail({
                to: email,
                subject: `Sign in to ${config.appName}`,
                text: `Click to sign in to ${config.appName}:\n\n${verifyUrl}\n\nThis link expires in 15 minutes.`,
                html: `<p>Click to sign in to <strong>${escapeHtml(config.appName)}</strong>:</p><p><a href="${escapeHtml(verifyUrl)}">Sign in</a></p><p>This link expires in 15 minutes.</p>`
            });
        } else {
            logger.warn('[Auth] Email service not configured; magic link not sent', { verifyUrl });
        }

        const responseBody: Record<string, unknown> = {
            success: true,
            message: emailService
                ? 'If that email is registered, we sent a sign-in link.'
                : 'Email is not configured. Use the sign-in link below (local dev only).'
        };
        if (!emailService) {
            responseBody.verifyUrl = verifyUrl;
        }

        return {
            status: 200,
            body: responseBody
        };
    } catch (error) {
        logger.error('[Auth] request-link failed:', error);
        return {
            status: 500,
            body: { error: error instanceof Error ? error.message : 'Failed to send sign-in link' }
        };
    }
}

export async function handleVerifyMagicLink(
    request: Request,
    platform: AuthPlatform | undefined,
    config: AuthConfig,
    redirectPath = '/',
    serverEnv?: Record<string, unknown>
): Promise<HandlerResult> {
    const kv = getAuthKv(platform);
    if (!kv) {
        return { status: 503, body: { error: 'Auth storage not configured' } };
    }

    const env = serverEnv ?? (await getEnv(platform?.env));
    const secret = env.SESSION_SIGNING_SECRET as string | undefined;
    if (!secret) {
        return { status: 503, body: { error: 'SESSION_SIGNING_SECRET not configured' } };
    }

    const url = new URL(request.url);
    const token = url.searchParams.get('token')?.trim();
    if (!token) {
        return { status: 400, body: { error: 'Missing token' } };
    }

    const storage = new AuthStorage(kv);
    const tokenHash = await sha256Hex(token);
    const userId = await storage.consumeMagicLink(tokenHash);
    if (!userId) {
        return { status: 400, body: { error: 'Invalid or expired sign-in link' } };
    }

    const user = await storage.markEmailVerified(userId);
    if (!user) {
        return { status: 400, body: { error: 'User not found' } };
    }

    if (!config.requirePaidSubscription) {
        await storage.setEntitlementActive(userId);
    }

    const { cookie } = await createSignedSession(kv, userId, config, secret);
    const redirectTo = url.searchParams.get('next')?.startsWith('/') ? url.searchParams.get('next')! : redirectPath;
    const baseUrl = resolveAppBaseUrl(request, config);
    const location = `${baseUrl}${redirectTo}`;

    return {
        status: 302,
        body: { success: true },
        headers: {
            Location: location,
            'Set-Cookie': cookie
        }
    };
}

function escapeHtml(text: string): string {
    return text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}
