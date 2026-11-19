import type { RequestHandler } from './$types';
import { snakeRematchRoutes } from '#lib/server/rematchRoutes.js';

export const POST: RequestHandler = snakeRematchRoutes.rematch as unknown as RequestHandler;
