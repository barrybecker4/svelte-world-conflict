/**
 * Magic-link email authentication handlers
 */

import { createEmailService } from '../email/emailService';
import { getEnv } from '../envLoader';
import { escapeHtml } from '../htmlUtils';
import { logger } from '../../shared';
import type { AuthConfig, HandlerResult } from '../../shared';
import { AuthStorage } from './AuthStorage';
import { randomToken, sha256Hex, isValidEmail, normalizeEmail } from './crypto';
import { createSignedSession } from './sessionHandler';
import { type AuthPlatform, getAuthKv, isLocalDevHostname, isLocalDevRequest } from './authPlatform';
import { appendAuthCode } from './authHandoff';
import { resolvePostVerifyLocation } from './profileReturn';
import { resolveAuthRedirect } from './safeAuthRedirect';

export type { AuthPlatform };

function isLocalDevBaseUrl(url: string): boolean {
    try {
        return isLocalDevHostname(new URL(url).hostname);
    } catch {
        return false;
    }
}

function formatExpiryLabel(ttlSeconds: number): string {
    const minutes = Math.max(1, Math.round(ttlSeconds / 60));
    return minutes === 1 ? '1 minute' : `${minutes} minutes`;
}

/**
 * HTML body for magic-link verify success.
 * Set the session cookie on this same-origin 200 response, then navigate to `location`.
 * Prefer this over `302` + Set-Cookie when leaving for another subdomain — browsers
 * (and email link scanners) often drop cookies on cross-site redirect responses.
 */
export function buildMagicLinkCompletionHtml(location: string): string {
    const safeAttr = escapeHtml(location);
    const safeJs = JSON.stringify(location);
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta http-equiv="refresh" content="0;url=${safeAttr}"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>Signing you in…</title>
</head>
<body>
<p>Signing you in…</p>
<p><a href="${safeAttr}">Continue</a></p>
<script>location.replace(${safeJs});</script>
</body>
</html>`;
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
    config: AuthConfig,
    serverEnv?: Record<string, unknown>
): Promise<HandlerResult> {
    const kv = getAuthKv(platform);
    if (!kv) {
        return { status: 503, body: { error: 'Auth storage not configured' } };
    }

    try {
        const payload = (await request.json()) as { email?: string; next?: string };
        const email = normalizeEmail(payload.email ?? '');
        if (!isValidEmail(email)) {
            return { status: 400, body: { error: 'Valid email is required' } };
        }

        const env = serverEnv ?? (await getEnv(platform?.env));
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
        const nextParam = resolveAuthRedirect(payload.next ?? null, '');
        let verifyUrl = `${baseUrl}/auth/verify?token=${encodeURIComponent(token)}`;
        if (nextParam) {
            verifyUrl += `&next=${encodeURIComponent(nextParam)}`;
        }
        const expiryLabel = formatExpiryLabel(config.magicLinkTtlSeconds);
        const fromRaw =
            (typeof env.AUTH_FROM_EMAIL === 'string' && env.AUTH_FROM_EMAIL.trim()) ||
            (typeof env.FEEDBACK_FROM_EMAIL === 'string' && env.FEEDBACK_FROM_EMAIL.trim()) ||
            undefined;
        // Resend prefers "Display Name <addr@domain>" when the domain is verified.
        const fromEmail = fromRaw ? (fromRaw.includes('<') ? fromRaw : `${config.appName} <${fromRaw}>`) : undefined;
        const emailService = createEmailService({
            ...env,
            ...(fromEmail ? { AUTH_FROM_EMAIL: fromEmail, FEEDBACK_FROM_EMAIL: fromEmail } : {})
        });

        if (emailService) {
            await emailService.sendEmail({
                to: email,
                subject: `Sign in to ${config.appName}`,
                text: `Click to sign in to ${config.appName}:\n\n${verifyUrl}\n\nThis link expires in ${expiryLabel}.`,
                html: `<p>Click to sign in to <strong>${escapeHtml(config.appName)}</strong>:</p><p><a href="${escapeHtml(verifyUrl)}">Sign in</a></p><p>This link expires in ${expiryLabel}.</p>`
            });
            return {
                status: 200,
                body: {
                    success: true,
                    emailSent: true,
                    message:
                        'Check your inbox for a sign-in link. It expires in about 15 minutes. If it is missing, check spam/junk.'
                }
            };
        }

        if (isLocalDevRequest(request)) {
            logger.warn('[Auth] Email service not configured; magic link not sent (local dev only)');
            return {
                status: 200,
                body: {
                    success: true,
                    emailSent: false,
                    message: 'Email is not configured. Use the sign-in link below (local dev only).',
                    verifyUrl
                }
            };
        }

        logger.error('[Auth] Email service not configured; refusing to pretend a link was emailed');
        return {
            status: 503,
            body: {
                error: 'Email delivery is not configured on this server (missing RESEND_API_KEY).'
            }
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

    const { cookie } = await createSignedSession(kv, userId, config, secret, request);
    const baseUrl = resolveAppBaseUrl(request, config);
    let location = resolvePostVerifyLocation({
        next: url.searchParams.get('next'),
        fallback: redirectPath,
        displayName: user.displayName,
        accountBaseUrl: baseUrl
    });
    try {
        const targetOrigin = new URL(location).origin;
        if (targetOrigin !== new URL(request.url).origin) {
            location = appendAuthCode(location, await storage.createHandoff(user.id, targetOrigin));
        }
    } catch {
        // Keep the original location when it is not an absolute URL.
    }

    return {
        status: 302,
        body: { success: true },
        headers: {
            Location: location,
            'Set-Cookie': cookie
        }
    };
}
