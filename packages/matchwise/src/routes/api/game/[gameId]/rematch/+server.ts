import type { RequestHandler } from './$types';
import { matchwiseRematchRoutes } from '$lib/server/rematchRoutes';

export const POST: RequestHandler = matchwiseRematchRoutes.rematch as unknown as RequestHandler;
