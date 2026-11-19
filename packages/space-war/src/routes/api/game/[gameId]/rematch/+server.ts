import type { RequestHandler } from './$types';
import { spaceWarRematchRoutes } from '#lib/server/rematchRoutes.js';

export const POST: RequestHandler = spaceWarRematchRoutes.rematch as unknown as RequestHandler;
