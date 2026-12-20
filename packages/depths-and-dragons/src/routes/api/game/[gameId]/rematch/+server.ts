import type { RequestHandler } from './$types';
import { dndRematchRoutes } from '#lib/server/rematchRoutes.js';

export const POST: RequestHandler = dndRematchRoutes.rematch as unknown as RequestHandler;
