import type { RequestHandler } from './$types';
import { galacticConflictRematchRoutes } from '$lib/server/rematchRoutes';

export const POST: RequestHandler = galacticConflictRematchRoutes.arrive as unknown as RequestHandler;
