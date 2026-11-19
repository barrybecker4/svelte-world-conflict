import type { RequestHandler } from './$types';
import { boggleRematchRoutes } from '#lib/server/rematchRoutes.js';

export const POST: RequestHandler = boggleRematchRoutes.arrive as unknown as RequestHandler;
