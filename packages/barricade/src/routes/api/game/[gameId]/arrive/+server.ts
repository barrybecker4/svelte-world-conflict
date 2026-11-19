import type { RequestHandler } from './$types';
import { barricadeRematchRoutes } from '#lib/server/rematchRoutes.js';

export const POST: RequestHandler = barricadeRematchRoutes.arrive as unknown as RequestHandler;
