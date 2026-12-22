import type { RequestHandler } from './$types';
import { callRematchRoutes } from '#lib/server/rematchRoutes.js';

export const POST: RequestHandler = callRematchRoutes.rematch as unknown as RequestHandler;
