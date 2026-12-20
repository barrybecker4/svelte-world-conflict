import type { RequestHandler } from './$types';
import { dndRematchRoutes } from '#lib/server/rematchRoutes.js';

export const POST: RequestHandler = dndRematchRoutes.arrive as unknown as RequestHandler;
