import type { RequestHandler } from './$types';
import { tttRematchRoutes } from '#lib/server/rematchRoutes.js';

export const POST: RequestHandler = tttRematchRoutes.rematch as unknown as RequestHandler;
