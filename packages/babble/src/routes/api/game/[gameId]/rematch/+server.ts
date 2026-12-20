import type { RequestHandler } from './$types';
import { babbleRematchRoutes } from '#lib/server/rematchRoutes.js';

export const POST: RequestHandler = babbleRematchRoutes.rematch as unknown as RequestHandler;
