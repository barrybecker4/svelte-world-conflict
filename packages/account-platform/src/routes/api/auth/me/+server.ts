import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import {
    AuthStorage,
    authContextToMeBody,
    emptyPlatformActivity
} from 'multiplayer-framework/server';
import { getAuthKv } from '#lib/server/auth/authConfig.js';

/** Origins allowed to read session state with credentials (catalog deep-link CTA). */
const CREDENTIALED_CORS_ORIGINS = new Set([
    'https://barrybecker4.org',
    'https://www.barrybecker4.org'
]);

function catalogCorsHeaders(origin: string | null): Record<string, string> {
    if (!origin || !CREDENTIALED_CORS_ORIGINS.has(origin)) return {};
    return {
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Credentials': 'true',
        'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
        Vary: 'Origin'
    };
}

export const OPTIONS: RequestHandler = async ({ request }) => {
    return new Response(null, {
        status: 204,
        headers: catalogCorsHeaders(request.headers.get('Origin'))
    });
};

export const GET: RequestHandler = async ({ locals, request, platform }) => {
    const body = authContextToMeBody({
        user: locals.user,
        entitlement: locals.entitlement,
        isEntitled: locals.isEntitled
    }) as Record<string, unknown>;

    if (locals.user?.emailVerifiedAt) {
        const kv = getAuthKv(platform);
        body.activity = kv
            ? await new AuthStorage(kv).getActivity(locals.user.id)
            : emptyPlatformActivity();
    }

    return json(body, { headers: catalogCorsHeaders(request.headers.get('Origin')) });
};
