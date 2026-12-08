import {
    appendAuthCode,
    AuthStorage,
    resolveAuthRedirect,
    sessionCookieIsSecure,
    sharedSessionCookies,
    type AuthKV
} from 'multiplayer-framework/server';
import type { AuthConfig, User } from 'multiplayer-framework/shared';

/** Host-only marker so a signed-in /login redirect cannot bounce forever. */
export const SSO_BOUNCE_COOKIE = 'bb4_sso_bounce';

export function hasSsoBounce(cookieHeader: string | null): boolean {
    if (!cookieHeader) return false;
    return cookieHeader.split(';').some(part => {
        const [name, ...rest] = part.trim().split('=');
        return name === SSO_BOUNCE_COOKIE && rest.join('=') === '1';
    });
}

export function ssoBounceCookie(secure: boolean, clear = false): string {
    const secureAttr = secure ? '; Secure' : '';
    const maxAge = clear ? 0 : 60;
    return `${SSO_BOUNCE_COOKIE}=1; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secureAttr}`;
}

/**
 * Signed-in /login must send the browser to `next` with a parent-domain session cookie.
 * The host-only cookie that account already accepted is not sent to a game subdomain,
 * which is the ERR_TOO_MANY_REDIRECTS loop. A second arrival in the same minute renders
 * the form instead of redirecting again.
 */
export async function signedInLoginResponse(input: {
    method: string;
    path: string;
    cookieHeader: string | null;
    next: string | null;
    user: User | null;
    isDataRequest: boolean;
    request: Request;
    kv: AuthKV | undefined;
    config: AuthConfig;
    signingSecret: string | undefined;
}): Promise<Response | null> {
    if (input.method !== 'GET' && input.method !== 'HEAD') return null;
    if (input.path !== '/login') return null;
    if (!input.user?.emailVerifiedAt) return null;
    if (hasSsoBounce(input.cookieHeader)) return null;

    let target = resolveAuthRedirect(input.next, '/profile');
    if (input.kv && input.user) {
        try {
            const targetOrigin = new URL(target).origin;
            if (targetOrigin !== new URL(input.request.url).origin) {
                const code = await new AuthStorage(input.kv).createHandoff(input.user.id, targetOrigin);
                target = appendAuthCode(target, code);
            }
        } catch {
            // A relative next stays on this host and does not need a handoff code.
        }
    }
    const headers = new Headers({
        location: target,
        'cache-control': 'private, no-store'
    });
    if (input.kv && input.signingSecret) {
        const cookies = await sharedSessionCookies(input.request, input.kv, input.config, input.signingSecret);
        for (const cookie of cookies) headers.append('Set-Cookie', cookie);
    }
    headers.append('Set-Cookie', ssoBounceCookie(sessionCookieIsSecure(input.config, input.request)));

    if (input.isDataRequest) {
        headers.set('content-type', 'application/json');
        return new Response(JSON.stringify({ type: 'redirect', status: 302, location: target }), {
            status: 200,
            headers
        });
    }
    return new Response(null, { status: 302, headers });
}
