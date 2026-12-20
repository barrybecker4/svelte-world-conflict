import type { RequestHandler } from './$types';
import { worldConflictRematchRoutes } from '#lib/server/rematchRoutes.js';

export const POST: RequestHandler = worldConflictRematchRoutes.rematch as unknown as RequestHandler;
