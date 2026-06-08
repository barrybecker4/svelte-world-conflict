import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { AuthStorage, createSignedSession } from 'multiplayer-framework/server';
import { getAuthKv, getDepthsAuthConfig, getMergedServerEnv, isHostAuthReady } from '$lib/server/auth/authConfig';

export const POST: RequestHandler = async ({ platform }) => {
    const env = await getMergedServerEnv(platform);
    if (env.E2E_TEST_MODE !== 'true') {
        return json({ error: 'Not found' }, { status: 404 });
    }

    const kv = getAuthKv(platform);
    if (!isHostAuthReady(kv, env)) {
        return json({ error: 'Host auth is not configured for E2E' }, { status: 503 });
    }

    const email =
        (typeof env.E2E_DND_HOST_EMAIL === 'string' && env.E2E_DND_HOST_EMAIL.trim()) ||
        'e2e-host@test.local';

    const storage = new AuthStorage(kv!);
    let user = await storage.findOrCreateUserByEmail(email);
    const verified = await storage.markEmailVerified(user.id);
    if (verified) {
        user = verified;
    }

    const config = getDepthsAuthConfig(env);
    const secret = env.SESSION_SIGNING_SECRET as string;
    const { cookie } = await createSignedSession(kv!, user.id, config, secret);

    return json({ email: user.email, cookie });
};
