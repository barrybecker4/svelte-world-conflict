import type { RequestHandler } from './$types';
import { webHockeyRematchRoutes } from '#lib/server/rematchRoutes.js';

export const POST: RequestHandler = webHockeyRematchRoutes.rematch as unknown as RequestHandler;
