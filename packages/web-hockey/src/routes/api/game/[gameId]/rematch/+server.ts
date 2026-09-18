import type { RequestHandler } from './$types';
import { webHockeyRematchRoutes } from '$lib/server/rematchRoutes';

export const POST: RequestHandler = webHockeyRematchRoutes.rematch as unknown as RequestHandler;
