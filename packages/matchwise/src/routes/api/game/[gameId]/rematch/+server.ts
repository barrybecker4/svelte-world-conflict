import type { RequestHandler } from './$types';
import { matchwiseRematchRoutes } from '#lib/server/rematchRoutes.js';

export const POST: RequestHandler = matchwiseRematchRoutes.rematch as unknown as RequestHandler;
