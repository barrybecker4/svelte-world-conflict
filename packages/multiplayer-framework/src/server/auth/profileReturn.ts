/**
 * Safe post-profile return targets for account-platform /profile.
 */

import { isAbsoluteAuthRedirect, resolveAuthRedirect } from './safeAuthRedirect';

/**
 * Resolve a `?next=` query value into a safe return URL, or null when absent/unsafe.
 * Empty-string fallback means "no return" (do not send the user to `/`).
 */
export function resolveProfileReturnTo(next: string | null | undefined): string | null {
    const resolved = resolveAuthRedirect(next, '');
    return resolved || null;
}

function isProfilePath(target: string): boolean {
    return target === '/profile' || target.startsWith('/profile?') || target.startsWith('/profile#');
}

/**
 * After magic-link verify, send users who still need a display name to `/profile`
 * while preserving a safe return target (so Save can send them back to the game).
 */
export function resolvePostVerifyLocation(options: {
    next: string | null | undefined;
    fallback: string;
    displayName: string | null | undefined;
    accountBaseUrl: string;
}): string {
    const redirectTo = resolveAuthRedirect(options.next, options.fallback);
    const baseUrl = options.accountBaseUrl.replace(/\/$/, '');
    const absoluteTarget = isAbsoluteAuthRedirect(redirectTo)
        ? redirectTo
        : `${baseUrl}${redirectTo.startsWith('/') ? redirectTo : `/${redirectTo}`}`;

    if (options.displayName?.trim()) {
        return absoluteTarget;
    }

    if (isProfilePath(redirectTo)) {
        return `${baseUrl}/profile`;
    }

    return `${baseUrl}/profile?next=${encodeURIComponent(absoluteTarget)}`;
}

/** Prefer a configured custom-domain origin over Cloudflare Pages aliases for SSO return URLs. */
export function canonicalGameOrigin(requestOrigin: string, env: Record<string, unknown>): string {
    const trimmedOrigin = requestOrigin.replace(/\/$/, '');
    let requestHost: string;
    try {
        requestHost = new URL(trimmedOrigin).hostname.toLowerCase();
    } catch {
        return trimmedOrigin;
    }

    const isPagesDev = requestHost === 'pages.dev' || requestHost.endsWith('.pages.dev');
    if (!isPagesDev) {
        return trimmedOrigin;
    }

    const configured = (env.AUTH_APP_BASE_URL as string | undefined)?.trim();
    if (!configured) {
        return trimmedOrigin;
    }

    try {
        const configuredUrl = new URL(configured);
        const configuredHost = configuredUrl.hostname.toLowerCase();
        if (configuredHost === 'pages.dev' || configuredHost.endsWith('.pages.dev')) {
            return trimmedOrigin;
        }
        if (configuredHost === 'localhost' || configuredHost === '127.0.0.1') {
            return trimmedOrigin;
        }
        return configuredUrl.origin;
    } catch {
        return trimmedOrigin;
    }
}

export function isExternalProfileReturn(returnTo: string, accountOrigin: string): boolean {
    if (!isAbsoluteAuthRedirect(returnTo)) {
        return false;
    }
    try {
        return new URL(returnTo).origin !== new URL(accountOrigin).origin;
    } catch {
        return false;
    }
}
