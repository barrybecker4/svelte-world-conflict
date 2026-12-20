import type { RequestHandler } from './$types';
import { babbleRematchRoutes } from '#lib/server/rematchRoutes.js';

export const POST: RequestHandler = babbleRematchRoutes.arrive as unknown as RequestHandler;
