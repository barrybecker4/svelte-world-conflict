import type { RequestHandler } from './$types';
import { spaceWarRematchRoutes } from '#lib/server/rematchRoutes.js';

export const POST: RequestHandler = spaceWarRematchRoutes.arrive as unknown as RequestHandler;
