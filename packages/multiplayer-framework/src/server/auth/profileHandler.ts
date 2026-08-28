/**
 * Platform account profile handlers (display name + newsletter opt-in)
 */

import { PLAYER_NAME_MAX_LENGTH } from '../../shared/game/validation';
import type { AuthConfig, HandlerResult } from '../../shared';
import { AuthStorage } from './AuthStorage';
import { type AuthPlatform, getAuthKv } from './authPlatform';
import { getAuthContext, authContextToMeBody } from './sessionHandler';
import {
    createResendAudienceClient,
    syncNewsletterOptInBestEffort
} from '../email/resendAudiences';

function validateDisplayName(raw: unknown): { ok: true; value: string } | { ok: false; error: string } {
    if (typeof raw !== 'string') {
        return { ok: false, error: 'Display name is required' };
    }
    const trimmed = raw.trim();
    if (!trimmed) {
        return { ok: false, error: 'Display name is required' };
    }
    if (trimmed.length > PLAYER_NAME_MAX_LENGTH) {
        return { ok: false, error: `Display name must be ${PLAYER_NAME_MAX_LENGTH} characters or fewer` };
    }
    if (/[\r\n]/.test(trimmed)) {
        return { ok: false, error: 'Display name must be a single line' };
    }
    return { ok: true, value: trimmed };
}

export async function handleUpdateDisplayName(
    request: Request,
    platform: AuthPlatform | undefined,
    config: AuthConfig,
    env: Record<string, unknown>
): Promise<HandlerResult> {
    const kv = getAuthKv(platform);
    if (!kv) {
        return { status: 503, body: { error: 'Auth storage not configured' } };
    }

    const ctx = await getAuthContext(request, kv, config, env);
    if (!ctx.user?.emailVerifiedAt) {
        return { status: 401, body: { error: 'Sign in required' } };
    }

    let payload: { displayName?: unknown };
    try {
        payload = (await request.json()) as { displayName?: unknown };
    } catch {
        return { status: 400, body: { error: 'Invalid JSON body' } };
    }

    const validated = validateDisplayName(payload.displayName);
    if (!validated.ok) {
        return { status: 400, body: { error: validated.error } };
    }

    const storage = new AuthStorage(kv);
    const updated = await storage.updateDisplayName(ctx.user.id, validated.value);
    if (!updated) {
        return { status: 404, body: { error: 'User not found' } };
    }

    return {
        status: 200,
        body: authContextToMeBody({
            user: updated,
            entitlement: ctx.entitlement,
            isEntitled: ctx.isEntitled
        })
    };
}

export async function handleUpdateNewsletterOptIn(
    request: Request,
    platform: AuthPlatform | undefined,
    config: AuthConfig,
    env: Record<string, unknown>
): Promise<HandlerResult> {
    const kv = getAuthKv(platform);
    if (!kv) {
        return { status: 503, body: { error: 'Auth storage not configured' } };
    }

    const ctx = await getAuthContext(request, kv, config, env);
    if (!ctx.user?.emailVerifiedAt) {
        return { status: 401, body: { error: 'Sign in required' } };
    }

    let payload: { optIn?: unknown; source?: unknown };
    try {
        payload = (await request.json()) as { optIn?: unknown; source?: unknown };
    } catch {
        return { status: 400, body: { error: 'Invalid JSON body' } };
    }

    if (typeof payload.optIn !== 'boolean') {
        return { status: 400, body: { error: 'optIn boolean is required' } };
    }

    const source =
        typeof payload.source === 'string' && payload.source.trim()
            ? payload.source.trim().slice(0, 64)
            : 'account-platform';

    const storage = new AuthStorage(kv);
    const updated = await storage.updateNewsletterOptIn(ctx.user.id, payload.optIn, source);
    if (!updated) {
        return { status: 404, body: { error: 'User not found' } };
    }

    const audience = createResendAudienceClient({
        RESEND_API_KEY: env.RESEND_API_KEY as string | undefined,
        RESEND_AUDIENCE_ID: env.RESEND_AUDIENCE_ID as string | undefined
    });
    await syncNewsletterOptInBestEffort(audience, {
        email: updated.email,
        firstName: updated.displayName,
        subscribed: !!updated.newsletterOptInAt
    });

    return {
        status: 200,
        body: authContextToMeBody({
            user: updated,
            entitlement: ctx.entitlement,
            isEntitled: ctx.isEntitled
        })
    };
}
