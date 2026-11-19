import type { RequestHandler } from './$types';
import { boggleRematchRoutes } from '#lib/server/rematchRoutes.js';

export const POST: RequestHandler = boggleRematchRoutes.rematch as unknown as RequestHandler;
