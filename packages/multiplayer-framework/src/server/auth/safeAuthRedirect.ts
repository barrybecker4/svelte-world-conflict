/**
 * Resolve post-verify / login `next` redirects safely.
 * Allows relative paths and absolute URLs on barrybecker4.org (and subdomains).
 */

const DEFAULT_ALLOWED_HOST_SUFFIXES = ['.barrybecker4.org', 'barrybecker4.org'] as const;

function isAllowedHost(hostname: string, allowedHostSuffixes: readonly string[]): boolean {
    const host = hostname.toLowerCase();
    for (const suffix of allowedHostSuffixes) {
        const s = suffix.toLowerCase();
        if (host === s || host.endsWith(s.startsWith('.') ? s : `.${s}`)) {
            return true;
        }
        if (!s.startsWith('.') && host === s) {
            return true;
        }
    }
    return false;
}

/**
 * Returns a safe redirect target: a relative path starting with `/`, or an absolute
 * https URL on an allowlisted host. Falls back when `next` is missing or unsafe.
 */
export function resolveAuthRedirect(
    next: string | null | undefined,
    fallback: string,
    options?: { allowedHostSuffixes?: readonly string[] }
): string {
    const allowed = options?.allowedHostSuffixes ?? DEFAULT_ALLOWED_HOST_SUFFIXES;
    // Empty fallback means "omit redirect" (e.g. optional next on magic-link request).
    const safeFallback = fallback === '' ? '' : fallback.startsWith('/') ? fallback : '/';

    if (!next || typeof next !== 'string') {
        return safeFallback;
    }

    const trimmed = next.trim();
    if (!trimmed || trimmed.includes('\\')) {
        return safeFallback;
    }

    // Relative path on the verify app (no scheme, no protocol-relative)
    if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
        return trimmed;
    }

    try {
        const url = new URL(trimmed);
        if (url.protocol !== 'https:' && url.protocol !== 'http:') {
            return safeFallback;
        }
        // Production SSO redirects must be https; allow http only for localhost testing
        const isLocal =
            url.hostname === 'localhost' ||
            url.hostname === '127.0.0.1' ||
            url.hostname.endsWith('.localhost');
        if (url.protocol === 'http:' && !isLocal) {
            return safeFallback;
        }
        if (!isLocal && !isAllowedHost(url.hostname, allowed)) {
            return safeFallback;
        }
        if (isLocal && url.protocol === 'http:') {
            return url.toString();
        }
        if (!isLocal && url.protocol === 'https:' && isAllowedHost(url.hostname, allowed)) {
            return url.toString();
        }
        return safeFallback;
    } catch {
        return safeFallback;
    }
}

/** True when the redirect target is an absolute URL (use as Location as-is). */
export function isAbsoluteAuthRedirect(target: string): boolean {
    return /^https?:\/\//i.test(target);
}
