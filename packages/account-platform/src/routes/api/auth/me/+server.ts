import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { authContextToMeBody } from 'multiplayer-framework/server';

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

export const GET: RequestHandler = async ({ locals, request }) => {
    return json(
        authContextToMeBody({
            user: locals.user,
            entitlement: locals.entitlement,
            isEntitled: locals.isEntitled
        }),
        { headers: catalogCorsHeaders(request.headers.get('Origin')) }
    );
};
