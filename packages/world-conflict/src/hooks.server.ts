import type { Handle } from '@sveltejs/kit/hooks';
import { env as workersEnv, waitUntil } from 'cloudflare:workers';
import { getAuthContext } from 'multiplayer-framework/server';
import {
    getAuthKv,
    getMergedServerEnv,
    getWorldConflictAuthConfig
} from '#lib/server/auth/authConfig.js';

function platformFromWorkers(): App.Platform {
    return {
        env: workersEnv as App.Platform['env'],
        context: { waitUntil },
        caches: globalThis.caches as App.Platform['caches']
    };
}

export const handle: Handle = async ({ event, resolve }) => {
    const requestEvent = event as { platform?: App.Platform };
    requestEvent.platform ??= platformFromWorkers();
    const kv = getAuthKv(event.platform);
    const env = await getMergedServerEnv(event.platform);
    const config = getWorldConflictAuthConfig(env);
    const ctx = await getAuthContext(event.request, kv, config, env);
    event.locals.user = ctx.user;
    return resolve(event);
};
