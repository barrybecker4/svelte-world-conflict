import {
    absoluteReturnUrl,
    acceptGameAuthHandoff,
    buildAccountPlatformLoginUrl,
    getAccountPlatformBaseUrl
} from 'multiplayer-framework/server';
import { getAuthKv, getMergedServerEnv, getMqAuthConfig } from './authConfig.js';
import { requireVerifiedHost } from './hostAuth.js';

type SignInEvent = {
    url: URL;
    request: Request;
    platform: App.Platform | undefined;
    isDataRequest: boolean;
};

/**
 * Answer /login and unauthenticated /configure with a real Response.
 * Vite's SSR prebundle can throw SvelteKit's `redirect()` from a different
 * class than the server checks, and the page renderer then turns that into
 * a 500 logged as `[object Object]`.
 */
export async function signInRedirectResponse(event: SignInEvent): Promise<Response | null> {
    const path = event.url.pathname.replace(/\/$/, '') || '/';
    if (event.request.method !== 'GET' && event.request.method !== 'HEAD') return null;

    if (path === '/login') {
        const env = await getMergedServerEnv(event.platform);
        const accountBase = getAccountPlatformBaseUrl(env, event.url.origin);
        const next = absoluteReturnUrl(event.url.origin, event.url.searchParams.get('next'), '/');
        const location = buildAccountPlatformLoginUrl(accountBase, next, {
            reason: event.url.searchParams.get('reason')
        });
        return redirectResponse(302, location, event.isDataRequest);
    }

    if (path !== '/configure') return null;

    if (!event.isDataRequest && event.url.searchParams.get('auth_code')?.trim()) {
        const env = await getMergedServerEnv(event.platform);
        const kv = getAuthKv(event.platform);
        const signingSecret = env.SESSION_SIGNING_SECRET;
        if (kv && typeof signingSecret === 'string' && signingSecret) {
            const accepted = await acceptGameAuthHandoff({
                request: event.request,
                accountBaseUrl: getAccountPlatformBaseUrl(env, event.url.origin),
                kv,
                config: getMqAuthConfig(env),
                signingSecret
            });
            if (accepted) {
                return new Response(null, {
                    status: 303,
                    headers: {
                        location: accepted.location,
                        'cache-control': 'private, no-store',
                        'set-cookie': accepted.cookie
                    }
                });
            }
        }
    }

    const result = await requireVerifiedHost(event.request, event.platform);
    if (result.ok) return null;

    if (result.status === 403) {
        return redirectResponse(303, '/account', event.isDataRequest);
    }

    const env = await getMergedServerEnv(event.platform);
    const accountBase = getAccountPlatformBaseUrl(env, event.url.origin);
    const next = absoluteReturnUrl(event.url.origin, '/configure');
    const location = buildAccountPlatformLoginUrl(
        accountBase,
        next,
        result.status === 503 ? { reason: 'auth-setup' } : undefined
    );
    return redirectResponse(303, location, event.isDataRequest);
}

export function redirectResponse(status: number, location: string, isDataRequest: boolean): Response {
    if (isDataRequest) {
        return new Response(JSON.stringify({ type: 'redirect', status, location }), {
            status: 200,
            headers: {
                'content-type': 'application/json',
                'cache-control': 'private, no-store'
            }
        });
    }
    return new Response(null, {
        status,
        headers: { location }
    });
}
