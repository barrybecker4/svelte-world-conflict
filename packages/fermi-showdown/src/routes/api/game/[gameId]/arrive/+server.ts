import type { RequestHandler } from './$types';
import { fermiRematchRoutes } from '#lib/server/rematchRoutes.js';

export const POST: RequestHandler = fermiRematchRoutes.arrive as unknown as RequestHandler;
