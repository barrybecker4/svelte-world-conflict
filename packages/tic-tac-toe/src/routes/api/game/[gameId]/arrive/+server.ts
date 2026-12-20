import type { RequestHandler } from './$types';
import { tttRematchRoutes } from '#lib/server/rematchRoutes.js';

export const POST: RequestHandler = tttRematchRoutes.arrive as unknown as RequestHandler;
