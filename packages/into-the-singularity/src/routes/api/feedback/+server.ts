import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { handleFeedback } from 'multiplayer-framework/server';
import { handleApiError } from '$lib/server/api-utils';

export const POST: RequestHandler = async ({ request, platform }) => {
    try {
        const result = await handleFeedback(request, platform);
        return json(result.body, { status: result.status });
    } catch (error) {
        return handleApiError(error, 'submitting feedback', { platform });
    }
};
