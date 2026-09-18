import type { RequestHandler } from './$types';
import { splashRematchRoutes } from '$lib/server/rematchRoutes';

export const POST: RequestHandler = splashRematchRoutes.rematch as unknown as RequestHandler;
