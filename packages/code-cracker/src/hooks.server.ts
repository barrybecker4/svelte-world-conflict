import type { Handle } from '@sveltejs/kit/hooks';
import { getAuthContext } from 'multiplayer-framework/server';
import { getAuthKv, getMergedServerEnv, getCodeCrackerAuthConfig } from '$lib/server/auth/authConfig';

export const handle: Handle = async ({ event, resolve }) => {
    const kv = getAuthKv(event.platform);
    const env = await getMergedServerEnv(event.platform);
    const config = getCodeCrackerAuthConfig(env);
    const ctx = await getAuthContext(event.request, kv, config, env);
    event.locals.user = ctx.user;
    return resolve(event);
};
