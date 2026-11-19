import type { RequestHandler } from './$types';
import { warfrontRematchRoutes } from '#lib/server/rematchRoutes.js';

export const POST: RequestHandler = warfrontRematchRoutes.arrive as unknown as RequestHandler;
