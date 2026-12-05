/**
 * Deep-link helpers for account.barrybecker4.org (platform SSO login).
 */

const DEFAULT_PROD_ACCOUNT_ORIGIN = 'https://account.barrybecker4.org';
const DEFAULT_LOCAL_ACCOUNT_ORIGIN = 'http://localhost:5191';

export function getAccountPlatformBaseUrl(env: Record<string, unknown>, requestOrigin?: string): string {
    const configured = (env.ACCOUNT_PLATFORM_URL as string | undefined)?.trim();
    if (configured) {
        return configured.replace(/\/$/, '');
    }
    try {
        if (requestOrigin) {
            const host = new URL(requestOrigin).hostname;
            if (host === 'localhost' || host === '127.0.0.1') {
                return DEFAULT_LOCAL_ACCOUNT_ORIGIN;
            }
        }
    } catch {
        // ignore
    }
    const appBase = (env.AUTH_APP_BASE_URL as string | undefined)?.trim();
    if (appBase) {
        try {
            const host = new URL(appBase).hostname;
            if (host === 'localhost' || host === '127.0.0.1') {
                return DEFAULT_LOCAL_ACCOUNT_ORIGIN;
            }
        } catch {
            // ignore
        }
    }
    return DEFAULT_PROD_ACCOUNT_ORIGIN;
}

/**
 * Build account-platform login URL with an allowlisted absolute `next` return URL.
 */
export function buildAccountPlatformLoginUrl(
    accountPlatformOrigin: string,
    nextAbsoluteUrl: string,
    extras?: { reason?: string | null }
): string {
    const base = accountPlatformOrigin.replace(/\/$/, '');
    const url = new URL(`${base}/login`);
    url.searchParams.set('next', nextAbsoluteUrl);
    if (extras?.reason) {
        url.searchParams.set('reason', extras.reason);
    }
    return url.toString();
}

/**
 * SvelteKit 3+ forbids external redirects unless opted in.
 * Pass the result as the third argument to `redirect(status, location, opts)`.
 */
export function accountPlatformRedirectOpts(accountPlatformOrigin: string): { external: string[] } {
    return { external: [accountPlatformOrigin.replace(/\/$/, '')] };
}

/** Resolve a relative next path against the game origin into an absolute URL. */
export function absoluteReturnUrl(gameOrigin: string, nextPathOrUrl: string | null | undefined, fallbackPath = '/'): string {
    const origin = gameOrigin.replace(/\/$/, '');
    const next = (nextPathOrUrl ?? fallbackPath).trim() || fallbackPath;
    if (/^https?:\/\//i.test(next)) {
        return next;
    }
    const path = next.startsWith('/') ? next : `/${next}`;
    return `${origin}${path}`;
}
