import type { RequestHandler } from './$types';
import { createFeedbackPostHandler } from 'multiplayer-framework/server';

export const POST: RequestHandler = createFeedbackPostHandler();
