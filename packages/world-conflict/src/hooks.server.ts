import type { Handle } from '@sveltejs/kit';
import { getAuthContext } from 'multiplayer-framework/server';
import {
    getAuthKv,
    getMergedServerEnv,
    getWorldConflictAuthConfig
} from '$lib/server/auth/authConfig';

export const handle: Handle = async ({ event, resolve }) => {
    const kv = getAuthKv(event.platform);
    const env = await getMergedServerEnv(event.platform);
    const config = getWorldConflictAuthConfig(env);
    const ctx = await getAuthContext(event.request, kv, config, env);
    event.locals.user = ctx.user;
    return resolve(event);
};
