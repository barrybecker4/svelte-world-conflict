import type { Handle } from '@sveltejs/kit';
import { getAuthContext } from 'multiplayer-framework/server';
import { getAccountAuthConfig, getAuthKv, getMergedServerEnv } from '#lib/server/auth/authConfig.js';
import { signedInLoginResponse } from '#lib/server/auth/signedInLogin.js';

export const handle: Handle = async ({ event, resolve }) => {
    const kv = getAuthKv(event.platform);
    const env = await getMergedServerEnv(event.platform);
    const config = getAccountAuthConfig(env);
    const ctx = await getAuthContext(event.request, kv, config, env);
    event.locals.user = ctx.user;
    event.locals.entitlement = ctx.entitlement;
    event.locals.isEntitled = ctx.isEntitled;
    const signIn = await signedInLoginResponse({
        method: event.request.method,
        path: event.url.pathname,
        cookieHeader: event.request.headers.get('cookie'),
        next: event.url.searchParams.get('next'),
        user: ctx.user,
        isDataRequest: event.isDataRequest,
        request: event.request,
        kv,
        config,
        signingSecret: typeof env.SESSION_SIGNING_SECRET === 'string' ? env.SESSION_SIGNING_SECRET : undefined
    });
    if (signIn) return signIn;
    return resolve(event);
};
