import type { RequestHandler } from './$types';
import { matchwiseRematchRoutes } from '$lib/server/rematchRoutes';

export const POST: RequestHandler = matchwiseRematchRoutes.arrive as unknown as RequestHandler;
