import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { AuthStorage } from 'multiplayer-framework/server';
import { getAuthKv } from '#lib/server/auth/authConfig.js';

/** Redeem a one-time code issued for a game origin. The code is the credential. */
export const POST: RequestHandler = async ({ request, platform }) => {
    const kv = getAuthKv(platform);
    if (!kv) {
        return json({ error: 'Auth storage not configured' }, { status: 503 });
    }
    let code = '';
    let origin = '';
    try {
        const body = (await request.json()) as { code?: string; origin?: string };
        code = body.code?.trim() ?? '';
        origin = body.origin?.trim() ?? '';
    } catch {
        return json({ error: 'Invalid handoff request' }, { status: 400 });
    }
    if (!code || !origin) {
        return json({ error: 'Invalid handoff request' }, { status: 400 });
    }
    const storage = new AuthStorage(kv);
    const user = await storage.consumeHandoff(code, origin);
    if (!user) {
        return json({ error: 'Invalid or expired sign-in handoff' }, { status: 400 });
    }
    const entitlement = await storage.getEntitlement(user.id);
    return json({ user, entitlement });
};
