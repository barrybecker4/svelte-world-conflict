import type { RequestHandler } from './$types';
import { singularityRematchRoutes } from '#lib/server/rematchRoutes.js';

export const POST: RequestHandler = singularityRematchRoutes.rematch as unknown as RequestHandler;
