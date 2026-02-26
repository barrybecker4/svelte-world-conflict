/**
 * API endpoint for submitting feedback
 */

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { handleFeedback } from 'multiplayer-framework/server';

export const POST: RequestHandler = async ({ request, platform }) => {
    const result = await handleFeedback(request, platform);
    const body = result.body;
    const status = result.status;
    return json(body, { status });
};
