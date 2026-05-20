import type { RequestHandler } from './$types';
import { handleFeedback } from 'multiplayer-framework/server';

export const POST: RequestHandler = async (event) => {
    return handleFeedback(event);
};
