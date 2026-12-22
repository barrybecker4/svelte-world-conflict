import type { RequestHandler } from './$types';
import { callRematchRoutes } from '#lib/server/rematchRoutes.js';

export const POST: RequestHandler = callRematchRoutes.arrive as unknown as RequestHandler;
