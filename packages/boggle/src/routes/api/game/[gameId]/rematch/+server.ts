import type { RequestHandler } from './$types';
import { boggleRematchRoutes } from '$lib/server/rematchRoutes';

export const POST: RequestHandler = boggleRematchRoutes.rematch as unknown as RequestHandler;
