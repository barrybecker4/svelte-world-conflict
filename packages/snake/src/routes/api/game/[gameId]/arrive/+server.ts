import type { RequestHandler } from './$types';
import { snakeRematchRoutes } from '#lib/server/rematchRoutes.js';

export const POST: RequestHandler = snakeRematchRoutes.arrive as unknown as RequestHandler;
