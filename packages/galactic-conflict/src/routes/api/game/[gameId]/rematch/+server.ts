import type { RequestHandler } from './$types';
import { galacticConflictRematchRoutes } from '$lib/server/rematchRoutes';

export const POST: RequestHandler = galacticConflictRematchRoutes.rematch as unknown as RequestHandler;
