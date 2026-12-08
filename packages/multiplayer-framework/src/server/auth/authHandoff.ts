import type { AuthConfig, Entitlement, User } from '../../shared';
import { AuthStorage, type AuthKV } from './AuthStorage';
import { createSignedSession } from './sessionHandler';

export const AUTH_HANDOFF_PARAM = 'auth_code';

export function appendAuthCode(location: string, code: string): string {
    const url = new URL(location);
    url.searchParams.set(AUTH_HANDOFF_PARAM, code);
    return url.toString();
}

type HandoffFetch = (
    input: string,
    init: { method: string; headers: Record<string, string>; body: string }
) => Promise<Response>;

/**
 * Redeem `auth_code` against the account app and open a host-only session on this game.
 * The account cookie is signed for the account app. A game that does not share that
 * signing secret or AUTH_KV never sees the user, which bounces Sign in to host back
 * to the login page. The host-only cookie is signed with this game's own secret.
 */
export async function acceptGameAuthHandoff(input: {
    request: Request;
    accountBaseUrl: string;
    kv: AuthKV;
    config: AuthConfig;
    signingSecret: string;
    fetchImpl?: HandoffFetch;
}): Promise<{ cookie: string; location: string } | null> {
    const url = new URL(input.request.url);
    const code = url.searchParams.get(AUTH_HANDOFF_PARAM)?.trim();
    if (!code) return null;
    url.searchParams.delete(AUTH_HANDOFF_PARAM);
    const location = url.toString();
    const fetchImpl = input.fetchImpl ?? fetch;
    let user: User | null = null;
    let entitlement: Entitlement | null = null;
    try {
        const response = await fetchImpl(`${input.accountBaseUrl.replace(/\/$/, '')}/api/auth/handoff`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ code, origin: url.origin })
        });
        if (!response.ok) return null;
        const body = (await response.json()) as { user?: User; entitlement?: Entitlement | null };
        if (body.user?.id && body.user.email && body.user.emailVerifiedAt) {
            user = body.user;
            entitlement = body.entitlement ?? null;
        }
    } catch {
        return null;
    }
    if (!user) return null;

    const storage = new AuthStorage(input.kv);
    await storage.saveUser(user);
    if (entitlement) {
        await storage.saveEntitlement(user.id, entitlement);
    }
    const { cookie } = await createSignedSession(
        input.kv,
        user.id,
        { ...input.config, cookieDomain: undefined },
        input.signingSecret,
        input.request
    );
    return { cookie, location };
}
