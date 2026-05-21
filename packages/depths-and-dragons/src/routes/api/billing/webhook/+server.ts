import type { RequestHandler } from './$types';
import { handleStripeWebhook } from 'multiplayer-framework/server';

export const POST: RequestHandler = async ({ request, platform }) => {
    const result = await handleStripeWebhook(request, platform);
    return new Response(JSON.stringify(result.body), {
        status: result.status,
        headers: { 'Content-Type': 'application/json' }
    });
};
