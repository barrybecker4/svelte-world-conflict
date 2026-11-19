import type { RequestHandler } from './$types';
import { warfrontRematchRoutes } from '#lib/server/rematchRoutes.js';

export const POST: RequestHandler = warfrontRematchRoutes.rematch as unknown as RequestHandler;
